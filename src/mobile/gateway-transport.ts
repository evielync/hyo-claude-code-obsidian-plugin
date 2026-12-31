// Mobile replacement for ClaudeTransport. Same public interface (spawn,
// sendUserMessage, sendPermissionResponse, sendInterrupt, stop, isRunning)
// so the hooks that drive the chat UI (useSessionManager, useChatEngine)
// need almost no change — only the object they `new` up.
//
// Desktop's ClaudeTransport owns a real `claude` child_process per tab.
// GatewayTransport owns nothing locally: it registers this tab's id with
// the shared GatewayClient socket and forwards whatever the gateway streams
// back for that tabId to `onMessage`, exactly like ClaudeTransport forwards
// parsed stdout lines.

import { debug } from "./debug";
import { GatewayClient } from "./gateway-client";
import type { PromptContentBlock } from "../types/content-blocks";
import { field, str } from "../types/json";

// The Sonnet 5 family runs 1M context natively and doesn't accept a "[1m]"
// suffix. Stale saved data could still carry one, so strip it and keep the
// rest of the ID, which is what tells Sonnet 5 and Sonnet 5.5 apart.
export function normalizeModelId(id: string): string {
  if (id.startsWith("claude-sonnet-5") && id.includes("[1m]")) {
    return id.replace(/\[1m\]/g, "");
  }
  return id;
}

export interface TransportOptions {
  gatewayUrl: string;
  // Identifies this conversation to the gateway. Should stay stable for the
  // lifetime of a chat tab so reconnects/interrupts/stops target the right
  // server-side process. Auto-generated if omitted.
  tabId?: string;
  sessionId?: string;
  resume?: boolean;
  // Voice mode only: the spoken-conversation persona, sent with every prompt so
  // the gateway applies it via --append-system-prompt on any (re)spawn. Undefined
  // in text mode, so text sessions are unchanged.
  appendSystemPrompt?: string;
  /** A Claude Code stream-json event, as the gateway forwarded it. */
  onMessage: (msg: unknown) => void;
  onError: (error: string) => void;
  onClose: (code: number | null) => void;
  /**
   * The Mac had let this tab go (the phone was away too long) and it is
   * listening again: anything said while it was away has to be read back.
   */
  onRejoin?: () => void;
  // Kept for structural parity with ClaudeTransport's TransportOptions —
  // the gateway locks these server-side (always agent "chad", Sonnet 5,
  // permission-mode "default"), so none of these are sent over the wire.
  cliPath?: string;
  cwd?: string;
  model?: string;
  permissionMode?: string;
  agent?: string;
  maxOutputTokens?: number;
}

function genTabId(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// The `prompt` RPC carries both shapes: `content` (the block array, verbatim)
// and `text` (the same message flattened). The gateway writes `content`
// straight to the CLI's stream-json stdin, which accepts image and document
// blocks; `text` is what an older gateway reads.
function flattenContentBlocks(blocks: PromptContentBlock[]): string {
  const textParts: string[] = [];
  for (const b of blocks) {
    if (b.type === "text" && b.text) textParts.push(b.text);
  }
  return textParts.join("\n\n");
}

export class GatewayTransport {
  private client: GatewayClient;
  private tabId: string;
  private options: TransportOptions;
  private running = false;

  constructor(options: TransportOptions) {
    this.options = options;
    this.tabId = options.tabId || genTabId();
    this.client = GatewayClient.get(options.gatewayUrl);
  }

  /** The id the Mac knows this conversation's tab by. */
  get wireId(): string {
    return this.tabId;
  }

  /**
   * Hear the conversation live now, before anything is sent: the Mac
   * subscribes this tab to its one process for the conversation and catches
   * it up on any turn under way.
   */
  attach(): void {
    this.client.attach(this.tabId, this.options.sessionId);
  }

  /** Stop hearing the conversation until it's next asked for. */
  detach(): void {
    this.client.detach(this.tabId);
  }

  /** The persona sent with each message (voice mode changes it). */
  setAppendSystemPrompt(prompt: string | undefined): void {
    this.options.appendSystemPrompt = prompt;
  }

  /** The conversation id this tab sends with (a new conversation's is minted on the phone). */
  setSessionId(sessionId: string): void {
    this.options.sessionId = sessionId;
  }

  spawn(): void {
    this.client.registerTab(this.tabId, (msg) => {
      if (msg.type === "stream") {
        // Learn the CLI's real session id the moment it reports one. The
        // gateway kills every live process when the socket drops and
        // respawns on the next prompt, so the id we send has to track the
        // live session — not stay frozen at whatever we were constructed
        // with (undefined, for a chat that started fresh). Without this, a
        // respawn silently starts a brand-new session and the conversation
        // loses all its history.
        const ev = msg.event;
        const initSessionId = str(field(ev, "session_id"));
        if (field(ev, "type") === "system" && field(ev, "subtype") === "init" && initSessionId) {
          this.options.sessionId = initSessionId;
          this.options.resume = true;
        }
        this.options.onMessage(ev);
      } else if (msg.type === "closed") {
        // The conversation's process ended, but this tab still hears the
        // conversation (the next message starts a new one).
        if (msg.subscribed) {
          this.options.onClose(msg.code);
          return;
        }
        this.options.onClose(msg.code);
        // The Mac had let this tab go (away too long, or the Mac restarted):
        // hear it again, caught up on anything under way.
        if (msg.gone && this.running) {
          this.attach();
          this.options.onRejoin?.();
        }
      } else if (msg.type === "error") {
        this.options.onError(msg.error);
      }
    });
    this.running = true;
    debug("[hyo-gateway] Tab registered:", this.tabId);
  }

  sendUserMessage(content: string | PromptContentBlock[], askFirst?: boolean, sendExtra: { qid?: string; silent?: boolean; permissionMode?: string; effort?: string; model?: string } = {}): void {
    // The tab's model as it is now: a conversation's history (and the model
    // it was built on) can arrive after this transport was made.
    const { model, ...extra } = sendExtra;
    const blocks = typeof content === "string" ? undefined : content;
    const text = typeof content === "string" ? content : flattenContentBlocks(content);
    // sessionId/resume are consulted by the gateway whenever it has no live
    // process for this tabId — the first prompt, and again after any socket
    // drop (the gateway reaps its processes on disconnect). They're kept
    // current from the CLI's own init event, so a respawn resumes the same
    // session rather than starting a fresh one. askFirst likewise reflects
    // the live "Ask First" toggle at send time rather than being fixed at spawn.
    this.client.sendPrompt(this.tabId, text, this.options.sessionId, this.options.resume, askFirst, this.options.appendSystemPrompt, this.options.agent, model || this.options.model, blocks, extra);
  }

  /** Change the conversation's reasoning effort on the Mac (every view shows it). */
  setEffort(effort: string): void {
    this.client.setEffort(this.tabId, this.options.sessionId, effort);
  }

  /** Change the conversation's model on the Mac (every view shows it). */
  setModel(model: string): void {
    this.options.model = model;
    this.client.setModel(this.tabId, this.options.sessionId, model);
  }

  /** Change the conversation's permission mode on the Mac (every view shows it). */
  setPermissionMode(mode: string): void {
    this.client.setPermissionMode(this.tabId, this.options.sessionId, mode);
  }

  /** Ask the Mac for a fresh process on the next message (once nothing runs in it). */
  restartProcess(): void {
    this.client.restart(this.tabId);
  }

  sendPermissionResponse(
    requestId: string,
    behavior: "allow" | "allow_always" | "deny",
    toolName?: string,
    updatedInput?: Record<string, unknown>
  ): void {
    this.client.sendPermission(this.tabId, requestId, behavior, toolName, updatedInput);
  }

  sendInterrupt(): void {
    this.client.interrupt(this.tabId);
  }

  /** "Send now" on a waiting message: the Mac sends it into the reply under way (every view shows it). */
  sendNow(qid: string): void {
    this.client.sendNow(this.tabId, qid);
  }

  /** Stop hearing the conversation. Never stops its process or a turn on the Mac. */
  stop(): void {
    this.running = false;
    this.client.stop(this.tabId);
  }

  isRunning(): boolean {
    return this.running;
  }
}

// Desktop used this to gate onboarding on whether the local CLI binary
// existed. There's no local CLI on mobile — the gateway owns the Claude
// process — so this always reports true. Connection health is surfaced
// separately via GatewayClient's connection-status observable.
export function checkCliExists(_cliPath: string): boolean {
  return true;
}
