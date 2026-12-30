import { resolveLiveVoice } from "./voice/live-voice";
import { aboutYouFromNote } from "./voice/voice-call";
import { migrateVoiceSettings } from "./voice/dictation";
import { Plugin, WorkspaceLeaf, Platform, Notice, TFile, requireApiVersion } from "obsidian";
// Node built-ins are desktop-only, so they're loaded where they're used, and
// every use site is guarded by `!Platform.isMobile` (see platform/node.ts).
import { nodeFs, nodeOs, nodePath } from "./platform/node";
import { openPluginSettings, vaultAppId, vaultBasePath } from "./obsidian-internals";
import { errorMessage, isObject } from "./types/json";
import { HyoView, VIEW_TYPE_HYO } from "./HyoView";
import { HyoSettingTab, HyoSettings, DEFAULT_SETTINGS, dispatchSettingsChanged } from "./settings";
import { cleanupOldAttachments } from "./attachments";
import { debug, setDebug } from "./debug";
import { probeCliCapabilities } from "./cli-capabilities";
import { startGatewayHost, stopGatewayHost, GatewayStatus } from "./gateway-host";
import { setSessionOwnerFactory, shutdownSessionOwners, fileLock, onTurnEnded, setSyncTrace } from "./session-owner";
import { writeSyncTrace } from "./sync-trace";
import { ReadState, setReadStateFactory, readState, UNREAD_FILE } from "./read-state";
import { ClaudeTransport } from "./claude-transport";
import { OpenConversationsStore, setOpenConversationsFactory, legacyDesk, OPEN_LIST_FILE, type OpenEntry } from "./open-conversations";
import { getProjectDir, listPinned, takeLostPins, hasTranscript, transcriptLineCount } from "./session-parser";
import { CommandsManager } from "./commands";
import { updateClaude, detectClaude } from "./cli-probe";
import { compareVersions } from "./models";
import { setShowAllToolCalls } from "./components/ToolCallRun";
import { resolveWorkingDirectory } from "./working-directory";
import { parseHyoLink, type HyoLinkRequest } from "./hyo-link";
import { Dock } from "./dock";

// Per-device key for "This computer is the gateway" (see isGatewayHost).
const GATEWAY_HOST_KEY = "hyo-gateway-host";

/** What other plugins send with a `hyo-run-command` window event. */
interface RunCommandDetail {
  prompt?: unknown;
  notePath?: unknown;
}

declare global {
  interface Window {
    /** Developer-console switch for verbose tracing: `hyoDebug(true)`. */
    hyoDebug?: (on: boolean) => void;
  }
  interface WindowEventMap {
    "hyo-run-command": CustomEvent<RunCommandDetail | null | undefined>;
  }
}

// The saved open list (open-conversations.json). The store checks each
// entry again; this only turns the parsed file into entries, or null when
// there's no list in it.
function savedOpenEntries(raw: unknown): OpenEntry[] | null {
  const entries = isObject(raw) ? raw.entries : undefined;
  if (entries === undefined || entries === null) return null;
  if (!Array.isArray(entries)) return [];
  const out: OpenEntry[] = [];
  for (const e of entries) {
    if (!isObject(e) || typeof e.id !== "string") continue;
    out.push({ id: e.id, title: typeof e.title === "string" ? e.title : "", ...(e.pinned === true ? { pinned: true } : {}) });
  }
  return out;
}

// The saved unread list (unread.json): its ids, or null when there are none saved.
function savedUnreadIds(raw: unknown): string[] | null {
  const ids = isObject(raw) ? raw.unread : undefined;
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : null;
}

export default class HyoPlugin extends Plugin {
  settings: HyoSettings = DEFAULT_SETTINGS;

  // Note-header command button — see commands.ts.
  commands!: CommandsManager;

  // AI Commands seam: a command that arrived before the chat panel was
  // mounted is parked here and consumed by ChatPanel on mount. When the
  // panel is already open, `runCommand` is set and we call it directly.
  pendingCommand: { prompt: string; notePath?: string } | null = null;
  runCommand: ((prompt: string, notePath?: string) => void) | null = null;

  // obsidian://hyo links (see hyo-link.ts): parked until the chat panel takes them.
  pendingLink: HyoLinkRequest | null = null;
  openLink: ((req: HyoLinkRequest) => void) | null = null;

  // The dock on the edge of the window (dock.ts). Desktop only.
  dock: Dock | null = null;

  // Status bar indicator for mobile access (desktop only) — always shows
  // whether the gateway is actually up, so a silent failure is visible.
  private mobileStatusEl: HTMLElement | null = null;

  // Last reported gateway state — the settings tab's Mobile section reads
  // this to show the same truth as the status bar.
  gatewayStatus: GatewayStatus | null = null;

  async onload() {
    await this.loadSettings();
    this.app.workspace.onLayoutReady(() => void this.removeOldVoiceModels());
    // One Claude process per conversation, shared by every Hyo panel and the
    // phone (see session-owner.ts). The main chat is one of them. Desktop only.
    if (!Platform.isMobile) {
      const fs = nodeFs();
      const path = nodePath();
      const os = nodeOs();
      setSyncTrace(writeSyncTrace);
      setSessionOwnerFactory({
        make: (spec, on) =>
          new ClaudeTransport({
            cliPath: spec.cliPath,
            cwd: spec.cwd,
            model: spec.model,
            effort: spec.effort,
            permissionMode: spec.permissionMode,
            agent: spec.agent,
            sessionId: spec.sessionId || undefined,
            // Carry on what Claude has written; a conversation with no
            // transcript yet (new, or begun as a call) starts on its id.
            resume: !!spec.sessionId && hasTranscript(spec.cwd, spec.sessionId),
            maxOutputTokens: spec.maxOutputTokens,
            appendSystemPrompt: spec.appendSystemPrompt,
            settingSources: spec.settingSources,
            settingsPath: spec.settingsPath,
            ...on,
          }),
        mainLock: (cwd) =>
          fileLock(path.join(os.homedir(), ".hyo", `main-chat-${cwd.replace(/[^A-Za-z0-9]+/g, "-").slice(-80)}.lock`)),
        transcriptLines: (cwd, sessionId) => transcriptLineCount(cwd, sessionId),
      });
      // The open conversations, shared by every Hyo panel and the phone (see
      // open-conversations.ts). Saved next to the session metadata.
      setOpenConversationsFactory((cwd) => {
        const file = () => path.join(getProjectDir(cwd), OPEN_LIST_FILE);
        let warned = false;
        return new OpenConversationsStore({
          load: () => {
            try {
              if (!fs.existsSync(file())) return null;
              return savedOpenEntries(JSON.parse(fs.readFileSync(file(), "utf8")));
            } catch (e) {
              // Unreadable: start again from this computer's last open tabs.
              console.error("[hyo] Couldn't read the open conversations:", e);
              return null;
            }
          },
          save: (entries) => {
            fs.mkdirSync(path.dirname(file()), { recursive: true });
            fs.writeFileSync(file(), JSON.stringify({ version: 1, entries }, null, 2), "utf8");
          },
          // First run: the tabs this computer had open before the list was shared.
          seed: () => legacyDesk(window.localStorage.getItem(`hyo-open-tabs:${cwd}`)),
          // A pin whose conversation Claude Code has since deleted is unpinned.
          pins: () => {
            try {
              takeLostPins(cwd);
            } catch (e) {
              console.error("[hyo] Couldn't check the pinned conversations:", e);
            }
            return listPinned(cwd);
          },
          onSaveError: (e: unknown) => {
            if (warned) return;
            warned = true;
            new Notice(
              `Hyo couldn't save which conversations are open (${errorMessage(e)}). They stay open until Obsidian closes, and your phone still sees them.`,
              10000
            );
          },
        });
      });
      // Unread replies, shared by every view and the phone (read-state.ts).
      // Saved next to the open list. Every reply that finishes, in any
      // conversation, is unread unless someone has it on screen.
      setReadStateFactory((cwd) => {
        const file = () => path.join(getProjectDir(cwd), UNREAD_FILE);
        return new ReadState({
          load: () => {
            if (!fs.existsSync(file())) return null;
            return savedUnreadIds(JSON.parse(fs.readFileSync(file(), "utf8")));
          },
          save: (ids) => {
            fs.mkdirSync(path.dirname(file()), { recursive: true });
            fs.writeFileSync(file(), JSON.stringify({ version: 1, unread: ids }, null, 2), "utf8");
          },
        });
      });
      this.register(onTurnEnded((cwd, owner) => readState(cwd)?.replyFinished(owner.sessionId)));
    }
    setShowAllToolCalls(!!this.settings.showAllToolCalls);

    // Verbose "[hyo] ..." tracing is off by default. Expose the toggle so it
    // can be flipped from the developer console without a rebuild:
    //   hyoDebug(true)  → start logging (spawn args, effort level, CLI errors)
    //   hyoDebug(false) → stop
    window.hyoDebug = setDebug;

    // Detect CLI capabilities up front so the first message can already use
    // `--effort` where it's supported, rather than falling back to the
    // environment variable for one turn. Fire-and-forget — the transport
    // re-probes if this hasn't landed yet. Desktop only — mobile has no CLI.
    if (!Platform.isMobile) void probeCliCapabilities(this.settings.cliPath);

    this.registerView(VIEW_TYPE_HYO, (leaf) => new HyoView(leaf, this));

    // External trigger (e.g. the standalone AI Commands plugin, still running
    // during the transition): open a new chat pre-loaded with a prompt +
    // note. Generic seam — anything can fire `hyo-run-command` with
    // { prompt, notePath }. Kept alongside the merged commands.ts, which
    // calls runFromSeam() below directly instead of round-tripping an event.
    this.registerDomEvent(window, "hyo-run-command", (evt) => {
      const detail = evt.detail || {};
      const prompt = typeof detail.prompt === "string" ? detail.prompt : "";
      const notePath = typeof detail.notePath === "string" && detail.notePath ? detail.notePath : undefined;
      this.runFromSeam(prompt, notePath).catch((e: unknown) => {
        console.error("[hyo] Couldn't open the chat panel for a command:", e);
      });
    });

    // Note-header command button (folded in from the standalone AI Commands
    // plugin). Defers to that plugin while it's still enabled — see
    // CommandsManager.standaloneActive().
    this.commands = new CommandsManager(this.app, this);
    this.commands.onload();

    this.addRibbonIcon("message-circle", "Open Hyo", () => {
      void this.activateView();
    });

    this.addCommand({
      id: "open-chat-panel",
      name: "Open chat panel",
      callback: () => this.activateView(),
    });

    // obsidian://hyo opens the chat panel on desktop and phone; session= and
    // prompt= open a conversation or prefill a new one (see hyo-link.ts).
    this.registerObsidianProtocolHandler("hyo", async (params) => {
      const req = parseHyoLink(params);
      await this.activateView();
      if (!req) return;
      if (this.openLink) this.openLink(req);
      else this.pendingLink = req;
    });

    this.addSettingTab(new HyoSettingTab(this.app, this));

    // The dock: shown once the workspace is ready, and whenever Settings
    // switch it on or off.
    if (!Platform.isMobile) {
      const dock = (this.dock = new Dock(this));
      this.app.workspace.onLayoutReady(() => dock.sync());
      const onSettings = () => dock.sync();
      window.addEventListener("hyo-settings-changed", onSettings);
      this.register(() => window.removeEventListener("hyo-settings-changed", onSettings));
    }

    // Sweep old attachment files (> 1 day). Safe because active sessions
    // write far more recently, so only stale files get removed. Desktop only —
    // mobile writes no attachment files (the gateway host handles them).
    if (!Platform.isMobile) {
      try {
        const vaultBase = vaultBasePath(this.app);
        const attachmentsDir = nodePath().join(vaultBase, this.manifest.dir || "", "attachments");
        cleanupOldAttachments(attachmentsDir);
      } catch (e) {
        console.error("[hyo] Attachment cleanup setup failed:", e);
      }
    }

    // Host the mobile gateway from this Mac if this Mac is the gateway
    // (desktop only). The switch lives on this device, not in data.json.
    if (!Platform.isMobile && this.isGatewayHost()) {
      this.startMobileHost();
    }
  }

  // Parks a prompt (+ optional note path) and opens/reveals the chat panel,
  // exactly like the `hyo-run-command` window-event listener above. Both the
  // event listener (external triggers) and CommandsManager.fire() (the
  // in-plugin note-header button) go through this single seam.
  async runFromSeam(prompt: string, notePath?: string) {
    if (!prompt) return;
    this.pendingCommand = { prompt, notePath };
    await this.activateView();
    // If the panel is already mounted it wires up `runCommand`; consume here.
    // Otherwise ChatPanel's mount effect consumes `pendingCommand`.
    if (this.runCommand && this.pendingCommand) {
      const cmd = this.pendingCommand;
      this.pendingCommand = null;
      this.runCommand(cmd.prompt, cmd.notePath);
    }
  }

  // Opens a conversation in the side panel, the way an obsidian://hyo link
  // with session= does. The dock's pop-up uses it to move a chat over.
  async openInPanel(sessionId: string) {
    const req: HyoLinkRequest = { session: sessionId };
    await this.activateView();
    if (this.openLink) this.openLink(req);
    else this.pendingLink = req;
  }

  // "This computer is the gateway" — kept per device in this vault's local
  // storage, never in data.json, so Sync doesn't flip it on every other Mac.
  // Before this switch existed it was the synced `enableMobileAccess`; the
  // first read on each Mac seeds from that, so anyone already serving keeps
  // serving. After that, the local value alone decides.
  //
  // Stored as the words "on" and "off". Obsidian's saveLocalStorage deletes
  // the key for any falsy value, so a stored `false` reads back as "never
  // set". A plain boolean is still read, for values saved by 0.6.4.
  isGatewayHost(): boolean {
    const stored = this.readLocal(GATEWAY_HOST_KEY);
    if (stored === "on" || stored === true) return true;
    if (stored === "off" || stored === false) return false;
    const seeded = !!this.settings.enableMobileAccess;
    this.setGatewayHost(seeded);
    return seeded;
  }

  setGatewayHost(on: boolean) {
    this.writeLocal(GATEWAY_HOST_KEY, on ? "on" : "off");
  }

  // Obsidian's vault-scoped local storage (1.8.7+), with a vault-keyed
  // window.localStorage fallback for older versions.
  private readLocal(key: string): unknown {
    try {
      if (requireApiVersion("1.8.7")) {
        const stored: unknown = this.app.loadLocalStorage(key);
        return stored;
      }
      const raw = window.localStorage.getItem(`${this.localKeyPrefix()}-${key}`);
      return raw == null ? null : (JSON.parse(raw) as unknown);
    } catch {
      // Unreadable or not valid JSON: treat it as never set.
      return null;
    }
  }

  private writeLocal(key: string, value: unknown) {
    try {
      if (requireApiVersion("1.8.7")) this.app.saveLocalStorage(key, value);
      else window.localStorage.setItem(`${this.localKeyPrefix()}-${key}`, JSON.stringify(value));
    } catch (e) {
      console.error("[hyo] Couldn't save a device setting:", e);
    }
  }

  // The vault-keyed prefix older Obsidian versions (before saveLocalStorage) use.
  private localKeyPrefix(): string {
    return vaultAppId(this.app) || this.app.vault.getName();
  }

  // Renders the gateway's state into the status bar. "off" hides the item —
  // no indicator when mobile access is disabled, a live one whenever it's on.
  private renderMobileStatus(s: GatewayStatus) {
    if (Platform.isMobile) return;
    this.gatewayStatus = s;
    if (s.state === "off") {
      this.mobileStatusEl?.remove();
      this.mobileStatusEl = null;
      return;
    }
    if (!this.mobileStatusEl) {
      this.mobileStatusEl = this.addStatusBarItem();
      this.mobileStatusEl.addClass("mod-clickable");
      this.mobileStatusEl.onClickEvent(() => openPluginSettings(this.app, this.manifest.id));
    }
    const el = this.mobileStatusEl;
    if (s.state === "starting") {
      el.setText("📱 Mobile: starting…");
      el.setAttribute("aria-label", "Hyo mobile access is starting");
    } else if (s.state === "error") {
      el.setText("📱 Mobile: not working");
      el.setAttribute("aria-label", `Hyo mobile access failed: ${s.detail || "unknown error"}. Click to open settings.`);
    } else {
      el.setText(s.clients > 0 ? `📱 Mobile: on · ${s.clients} connected` : "📱 Mobile: on");
      el.setAttribute("aria-label", s.url ? `Phone address: ${s.url}` : "Hyo mobile access is on");
    }
  }

  startMobileHost() {
    if (Platform.isMobile) return;
    try {
      const vault = vaultBasePath(this.app);
      startGatewayHost({
        port: this.settings.gatewayPort,
        vault,
        // Conversations live in the Working directory, the same folder the
        // desktop panels use, which can differ from the vault.
        cwd: resolveWorkingDirectory(this.settings.workingDirectory, vault),
        getCwd: () => resolveWorkingDirectory(this.settings.workingDirectory, vault),
        cliPath: this.settings.cliPath,
        defaultAgent: this.settings.defaultAgent,
        defaultModel: this.settings.model,
        // The phone's live calls are signed here with the desktop's settings.
        getLiveVoice: () => ({
          openAiApiKey: this.settings.openAiApiKey || "",
          ...(() => {
            const v = resolveLiveVoice(this.settings.gptLiveVoice, this.settings.gptLiveCustomVoices);
            return { voice: v.voice, voiceDescription: v.description };
          })(),
          personality: this.settings.voicePersonality || "",
          getAboutYou: () => this.readAboutYou(),
        }),
        // Write the Mac's own tailnet address into the vault's settings. It
        // syncs to the phone, which then connects automatically — nothing to
        // paste on the phone. Only the Mac whose "This computer is the
        // gateway" switch is on runs this host, so only that Mac writes it.
        onConnectUrl: (url: string) => {
          // Only announce when the address is actually news — first setup or
          // a changed address. On every ordinary startup the status bar's
          // "📱 Mobile: on" is confirmation enough.
          if (this.settings.gatewayUrl !== url) {
            this.settings.gatewayUrl = url;
            void this.saveSettings();
            new Notice(
              `Hyo mobile access is on. Your phone will connect automatically once its settings sync.\n(Address, if you ever need it: ${url})`,
              15000,
            );
          }
        },
        onStatus: (s) => this.renderMobileStatus(s),
        // The phone's "Update Claude" button runs here. Same update as the
        // desktop card, then adopt the newest working Claude (the installer
        // can leave a fresh copy somewhere else) so the phone's resend
        // spawns it. Returns the path the gateway should spawn from now on.
        updateClaude: async (required, onPhase) => {
          const r = await updateClaude(this.settings.cliPath, required, onPhase);
          if (!r.ok) return r;
          const found = detectClaude();
          const newest = found.candidates
            .filter((c) => c.works && c.version)
            .sort((a, b) => compareVersions(b.version!, a.version!))[0];
          const chosen = newest?.path || found.path;
          if (chosen && chosen !== this.settings.cliPath) {
            this.settings.cliPath = chosen;
            await this.saveSettings();
          }
          return { ok: true, cliPath: this.settings.cliPath };
        },
      });
    } catch (e) {
      console.error("[hyo] Failed to start mobile gateway host:", e);
    }
  }

  stopMobileHost() {
    if (Platform.isMobile) return;
    try {
      stopGatewayHost();
    } catch (e) {
      console.error("[hyo] Failed to stop mobile gateway host:", e);
    }
  }

  /**
   * Versions before 0.9.5 downloaded speech-detection models (about 50 MB)
   * into the plugin folder for the ElevenLabs voice mode, which has since
   * been removed. Clear them out so they don't sit on disk unused.
   */
  private async removeOldVoiceModels(): Promise<void> {
    const dir = `${this.manifest.dir ?? ""}/vad-assets`;
    try {
      if (await this.app.vault.adapter.exists(dir)) await this.app.vault.adapter.rmdir(dir, true);
    } catch (e) {
      debug("[hyo] Couldn't remove the old voice models:", e);
    }
  }

  onunload() {
    this.commands?.onunload();
    // The dock lets go of its conversations before their processes end.
    this.dock?.unmount();
    this.dock = null;
    if (!Platform.isMobile) {
      try { stopGatewayHost(); } catch { /* ignore */ }
      // Obsidian is closing: every conversation's process (and any
      // background jobs in them) ends with it. Known limitation.
      try { shutdownSessionOwners(); } catch { /* ignore */ }
      setSessionOwnerFactory(null);
      setSyncTrace(null);
      setOpenConversationsFactory(null);
      setReadStateFactory(null);
    }
    // Unmount React and clean up child processes for all Hyo leaves
    this.app.workspace.getLeavesOfType(VIEW_TYPE_HYO).forEach((leaf) => {
      if (leaf.view instanceof HyoView) void leaf.view.onClose();
    });
  }

  /**
   * Settings → Voice → About you, read fresh for each call: the chosen note
   * (without its frontmatter) if there is one, else the typed text.
   */
  async readAboutYou(): Promise<string> {
    const notePath = (this.settings.voiceAboutYouNote || "").trim();
    if (notePath) {
      const f = this.app.vault.getAbstractFileByPath(notePath.endsWith(".md") ? notePath : `${notePath}.md`);
      if (f instanceof TFile) return aboutYouFromNote(await this.app.vault.cachedRead(f));
    }
    return this.settings.voiceAboutYou || "";
  }

  async loadSettings() {
    const loaded: unknown = await this.loadData();
    const saved: Record<string, unknown> = isObject(loaded) ? { ...loaded } : {};
    const voiceMigrated = migrateVoiceSettings(saved);
    this.settings = Object.assign({}, DEFAULT_SETTINGS, saved);
    if (voiceMigrated) await this.saveData(this.settings);
    // Reset stale shorthand model IDs to the default (Sonnet)
    const staleShorthands = ["opus", "sonnet", "haiku"];
    if (staleShorthands.includes(this.settings.model)) {
      this.settings.model = DEFAULT_SETTINGS.model;
      await this.saveData(this.settings);
    }
    // Sonnet 5 shipped in 0.3.5 with a "[1m]" suffix in its model ID. 0.3.6
    // dropped the suffix (Sonnet 5 runs 1M natively and doesn't accept it —
    // the API silently drops to 200K context if you pass it), but settings
    // saved under 0.3.5 still have the old string. Migrate it forward.
    if (this.settings.model === "claude-sonnet-5[1m]") {
      this.settings.model = "claude-sonnet-5";
      await this.saveData(this.settings);
    }
    // Opus 5.5 replaced Opus 5 in the picker. Anyone whose saved default was
    // Opus 5 moves up to 5.5 rather than being left pointing at a model that
    // is no longer in the list.
    if (this.settings.model === "claude-opus-5") {
      this.settings.model = "claude-opus-5-5";
      await this.saveData(this.settings);
    }
    // Sonnet 5.5 replaced Sonnet 5 in the picker, and is the default for new
    // installs. Anyone whose saved model was Sonnet 5 moves up to 5.5.
    if (this.settings.model === "claude-sonnet-5") {
      this.settings.model = "claude-sonnet-5-5";
      await this.saveData(this.settings);
    }
    // Haiku 5.5 replaced Haiku 4.5 in the picker. Anyone whose saved model was
    // Haiku 4.5 moves up to 5.5.
    if (this.settings.model === "claude-haiku-4-5-20251001") {
      this.settings.model = "claude-haiku-5-5";
      await this.saveData(this.settings);
    }
    // Opus 5.6 and Sonnet 5.6 replaced 5.5 in the picker, and Sonnet 5.6 is the
    // default for new installs. Runs after the older migrations above, so a
    // setting still on Opus 5 or Sonnet 5 lands on 5.6 too.
    if (this.settings.model === "claude-opus-5-5") {
      this.settings.model = "claude-opus-5-6";
      await this.saveData(this.settings);
    }
    if (this.settings.model === "claude-sonnet-5-5") {
      this.settings.model = "claude-sonnet-5-6";
      await this.saveData(this.settings);
    }
    // The CLI renamed the "default" permission mode to "manual" at some
    // point after 2.1.32. Settings saved under the old CLI still have the
    // old string, which the new CLI rejects as an invalid --permission-mode
    // value. Migrate it forward.
    if (this.settings.permissionMode === "default") {
      this.settings.permissionMode = "manual";
      await this.saveData(this.settings);
    }
    // Clear defaultAgent if no matching file exists in ~/.claude/agents/.
    // Fixes stale state from older plugin versions that hardcoded an agent name.
    // Desktop only — mobile can't scan the filesystem and its agent list comes
    // from the gateway.
    if (!Platform.isMobile && this.settings.defaultAgent) {
      try {
        const fs = nodeFs();
        const path = nodePath();
        const os = nodeOs();
        const agentFile = path.join(
          os.homedir(),
          ".claude",
          "agents",
          `${this.settings.defaultAgent}.md`
        );
        if (!fs.existsSync(agentFile)) {
          this.settings.defaultAgent = "";
          await this.saveData(this.settings);
        }
      } catch {
        this.settings.defaultAgent = "";
        await this.saveData(this.settings);
      }
    }
  }

  async saveSettings() {
    await this.saveData(this.settings);
    setShowAllToolCalls(!!this.settings.showAllToolCalls);
    dispatchSettingsChanged();
  }

  async activateView() {
    const { workspace } = this.app;

    let leaf: WorkspaceLeaf | null = null;
    const leaves = workspace.getLeavesOfType(VIEW_TYPE_HYO);

    if (leaves.length > 0) {
      leaf = leaves[0];
    } else {
      const rightLeaf = workspace.getRightLeaf(false);
      if (rightLeaf) {
        leaf = rightLeaf;
        await leaf.setViewState({ type: VIEW_TYPE_HYO, active: true });
      }
    }

    if (leaf) {
      await workspace.revealLeaf(leaf);
    }
  }
}
