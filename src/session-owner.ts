/**
 * One Claude process per conversation, owned by the Mac.
 *
 * A conversation can be open in several places at once: a Hyo panel on the
 * laptop, a second panel, and the phone (through the gateway, which runs on
 * the same Mac). Two processes writing to one conversation file lose each
 * other's turns and split the transcript, so every conversation's process
 * lives here, once, and every view of it subscribes:
 *
 *   - A desktop panel's session manager uses `OwnerTransport`, which has
 *     ClaudeTransport's shape but sends through the owner.
 *   - The gateway subscribes each of the phone's open conversations to the
 *     same owner (`gatewaySession`), tagged with the phone's tab id.
 *
 * Owners are keyed by working directory and Claude session id. The main chat
 * is one more owner, keyed by working directory alone: its session id can
 * change underneath it, it holds a lock against a second copy of Obsidian, and
 * it is never let go for being idle.
 *
 * Everyone gets every event from the one process. A message sent from one
 * view reaches all of them as `hyo_user_message` (with the sender's id for it,
 * so the sender knows it's its own). A message sent while a turn runs is held
 * and every view shows it queued (`hyo_queued`) until its turn starts, so
 * turns never interleave. A permission, question or plan answered in one view
 * is answered once, and the others are told (`hyo_permission_answered`).
 *
 * "Send now" on a waiting message (`sendNow`) writes it to Claude while the
 * reply is still running, to steer it. Claude holds it until the reply's next
 * step (a tool call finishing), takes it in, and carries on as one reply; it
 * echoes the message back (`--replay-user-messages`) the moment it does, and
 * every view moves it to that point (`hyo_steered`). Between the click and
 * the echo every view shows it as on its way (`hyo_steering`). A reply with
 * no steps left (only writing) ends without taking it in; Claude then answers
 * it as its next turn, so the owner starts that turn for it straight away
 * (`hyo_user_message`) and never sends it a second time. If the process ends
 * before Claude took it in, it goes back to the front of the queue.
 *
 * Someone opening a conversation mid-turn is caught up with `hyo_replay`: the
 * turn's events so far, the messages waiting, and any question still open.
 * History read from disk stops where the turn began (`turnStartLine`), so the
 * replay never doubles what history already shows.
 *
 * Leaving (closing a panel, closing the conversation on the phone, the phone
 * going away) never stops the process. An owner with nobody watching and
 * nothing running is let go after a grace period, and its process with it. An
 * idle process is also stopped after a long quiet spell; the next message
 * resumes the conversation in a fresh one.
 */

import { applyJobEvent, hasRunningJobs, jobList, type JobMap } from "./background-jobs";
import { nodeFs, nodePath } from "./platform/node";
import { asObject, errorCode, isObject, str, type JsonObject } from "./types/json";
import { blockTexts, isBlockList } from "./types/claude-session";

/** The id the phone uses for the main chat on the wire. */
export const MAIN_CHAT_WIRE_ID = "hyo-main-chat";

/** A message for Claude: plain text, or content blocks (text, images, files) as the CLI takes them. */
export type UserContent = string | unknown[];

/** How a permission, question or plan was answered. */
export type PermissionBehavior = "allow" | "allow_always" | "deny";

/** What a process reports to whoever started it: Claude's stream-json events (unchecked), its errors, its exit. */
export type ProcEvents = {
  onMessage: (e: unknown) => void;
  onError: (e: string) => void;
  onClose: (code: number | null) => void;
};

export interface OwnerSpec {
  cliPath: string;
  cwd: string;
  model: string;
  effort?: string;
  permissionMode: string;
  agent?: string;
  sessionId?: string | null;
  resume?: boolean;
  appendSystemPrompt?: string;
  maxOutputTokens?: number;
  /** Ask-first on the phone: which settings files the CLI reads, plus the phone's own allowlist. */
  settingSources?: string;
  settingsPath?: string;
  /**
   * Use the model and agent the conversation is already running on; this
   * spec's own only apply when it starts the process. The phone sends this,
   * so a conversation started on the laptop keeps the laptop's choices.
   */
  adopt?: boolean;
}

/** The parts of ClaudeTransport the owner drives. */
export interface ProcLike {
  spawn(): void;
  /** `uuid` comes back on Claude's echo of the message (see `canSteer`); a view's transport takes its own send options. */
  sendUserMessage(content: UserContent, opts?: { uuid?: string; qid?: string; silent?: boolean }): void;
  sendPermissionResponse(
    requestId: string,
    behavior: PermissionBehavior,
    toolName?: string,
    updatedInput?: Record<string, unknown>,
    destination?: string
  ): void;
  sendInterrupt(): void;
  stop(): void;
  isRunning(): boolean;
  /** Change the permission mode of the running process; returns the request's id (its answer comes back as a control_response). */
  setPermissionMode?(mode: string): string | void;
  /** Claude echoes the messages it takes in, so one can be sent mid-reply and followed (`--replay-user-messages`). */
  canSteer?(): boolean;
}

/** What a conversation's process is really running with, as every view shows it. */
export interface SessionInfo {
  permissionMode: string;
  /** The reasoning effort, once chosen or run with. */
  effort?: string;
  /** The model and agent, once the conversation has run here. */
  model?: string;
  agent?: string;
}

/** The CLI reports "manual" (Ask first) under its older name. */
export function normalizeMode(mode: string | undefined | null): string {
  if (!mode || mode === "default") return "manual";
  return mode;
}

/**
 * What a view says when the conversation's process ends under it, the same
 * on every device. Views only hear about a process that ended on its own: one
 * Hyo stopped or swapped on purpose (a call starting, a model, mode or effort
 * change, an idle spell, a restart) is never reported (see `onProcClose`), so
 * its SIGTERM exit (code 143) never shows as a crash. A clean exit, or one
 * outside a turn, says nothing.
 */
export function unexpectedExitNotice(code: number | null, wasGenerating: boolean): string | null {
  if (code === 0 || code === null || !wasGenerating) return null;
  return `_Claude process exited unexpectedly (code ${code}). Send your message again to carry on, or start a new conversation._`;
}

export type MakeProc = (spec: OwnerSpec, on: ProcEvents) => ProcLike;

/** What the owner itself tells every view, alongside Claude's events. */
export type OwnerNotice =
  | ({ type: "hyo_session_info" } & SessionInfo)
  | { type: "hyo_queued"; qid: string; text: string; steerable: boolean }
  | { type: "hyo_steering"; qid: string }
  | { type: "hyo_steered"; qid: string; text: string }
  | { type: "hyo_user_message"; qid: string; text: string; silent?: true }
  | { type: "hyo_queue_dropped"; qids: string[]; reason: "refused" | "stopped" }
  | { type: "hyo_owner_refused" }
  | { type: "hyo_permission_answered"; requestId: string; behavior: PermissionBehavior }
  | { type: "hyo_asks_open"; ids: string[]; turnOver?: true }
  | ReplayNotice;

/** Someone opening the conversation mid-turn is caught up with this. */
export interface ReplayNotice {
  type: "hyo_replay";
  turn: { qid?: string; text?: string; selfStarted: boolean; events: unknown[] } | null;
  /** Sent with "Send now" and on their way first, then the ones still waiting. */
  queued: ({ qid: string; text: string; steering: true } | { qid: string; text: string; steerable: boolean })[];
  /** Questions still waiting on an answer that the turn's events don't already carry. */
  asks: JsonObject[];
}

export interface Subscriber {
  /** Claude's events (unchecked) and the owner's own notices. */
  onEvent: (event: unknown) => void;
  onClose?: (code: number | null) => void;
  onError?: (error: string) => void;
}

export interface LockOps {
  /** Take the lock for this conversation; false if another live process holds it. */
  acquire(): boolean;
  release(): void;
}

export interface OwnerOptions {
  /** The main chat's lock against a second copy of Obsidian on this Mac. */
  lock?: LockOps;
  /** Never let go for being idle (the main chat). */
  keep?: boolean;
  /** The conversation this owner carries on. */
  sessionId?: string | null;
  /** How many lines the conversation's transcript has right now (null if unknown). */
  transcriptLines?: (sessionId: string) => number | null;
  /** How long an owner with nobody watching and nothing running waits before it's let go. */
  graceMs?: number;
  /** How long an idle process is kept before it's stopped (0: never). */
  procIdleMs?: number;
  onRelease?: (owner: SessionOwner) => void;
  /** Claude reported a session id this owner wasn't keyed by. */
  onSessionId?: (owner: SessionOwner, sessionId: string) => void;
  onTurnEnd?: (owner: SessionOwner) => void;
}

/** The turn under way, kept so someone opening the conversation mid-turn can be caught up. */
interface TurnRecord {
  qid?: string;
  text?: string;
  selfStarted?: boolean;
  startLine: number | null;
  /** Claude's events and the owner's notices, as every view was sent them. */
  events: unknown[];
}

interface QueuedSend {
  qid: string;
  /** Carries on the reply before it, with no message of its own (the nudge after a compaction). */
  silent?: boolean;
  from: string;
  spec: OwnerSpec;
  content: UserContent;
  text: string;
}

/** A waiting message sent to Claude mid-reply ("Send now"), until Claude takes it in. */
interface SteerSend extends QueuedSend {
  /** Sent with the message; Claude's echo and command_lifecycle events carry it back. */
  uuid: string;
  /** The reply ended before Claude took it in, so its own turn has been started for it. */
  turnStarted?: boolean;
}

export const DEFAULT_GRACE_MS = 3 * 60_000;
export const DEFAULT_PROC_IDLE_MS = 30 * 60_000;
const MAX_REPLAY_EVENTS = 20_000;
// A process that dies this soon after starting, with messages waiting, isn't
// started again for them: it would only die again.
const CRASH_LOOP_MS = 5_000;

/** What makes a different process: these change the CLI's arguments. */
function specKey(s: OwnerSpec): string {
  return JSON.stringify([s.appendSystemPrompt || "", s.agent || "", s.model, s.cliPath]);
}

function isSidechain(event: unknown): boolean {
  const e = asObject(event);
  return !!(e?.isSidechain || e?.parent_tool_use_id);
}

function isMainContent(event: unknown): boolean {
  const e = asObject(event);
  if (!e || isSidechain(e)) return false;
  if (e.type === "assistant") return true;
  if (e.type === "stream_event") {
    const t = (asObject(e.event) ?? e).type;
    return t === "content_block_start" || t === "content_block_delta";
  }
  return false;
}

function genQid(): string {
  return "q-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

/** A v4 UUID: Claude only takes a real one as a message's uuid. */
function genUuid(): string {
  // Web Crypto has randomUUID only in a secure context.
  const c: Partial<Pick<Crypto, "randomUUID">> | undefined = window.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** The person's words from a message: text blocks, without the hidden reminders. */
export function displayText(content: UserContent): string {
  const raw = typeof content === "string" ? content : blockTexts(content).join("\n");
  return raw.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").trim();
}

/**
 * Let a timer not hold the process open. In Node (the tests) a timer is an
 * object with `unref`; the browser's is a number, with nothing to do.
 */
function unref(id: number): number {
  const t: unknown = id;
  if (isUnrefable(t)) t.unref();
  return id;
}

function isUnrefable(t: unknown): t is { unref(): void } {
  return isObject(t) && typeof t.unref === "function";
}

export class SessionOwner {
  private proc: ProcLike | null = null;
  private procSpec: OwnerSpec | null = null;
  // The spec the conversation last ran on, kept after its process stops, so
  // an adopting sender (the phone) carries on with it.
  private lastSpec: OwnerSpec | null = null;
  private procStartedAt = 0;
  private subs = new Map<string, Subscriber>();
  private nextSub = 1;
  private generating = false;
  private jobs: JobMap = {};
  private _sessionId: string | null;
  private queue: QueuedSend[] = [];
  // Sent to Claude mid-reply and not yet taken in, oldest first.
  private steers: SteerSend[] = [];
  private turn: TurnRecord | null = null;
  // Asks Claude is waiting on (permissions, questions, plans), by request id.
  private openAsks = new Map<string, JsonObject>();
  private answered = new Set<string>();
  private graceTimer: number | null = null;
  private idleTimer: number | null = null;
  private released = false;
  private _seq = 0;
  // The permission mode the conversation runs in (what Claude last reported,
  // or what was last chosen), the mode its process was launched with, and a
  // mode change Claude couldn't make in place (it needs a fresh process).
  private mode: string | null = null;
  // The model the conversation runs on (chosen on any device).
  private model: string | null = null;
  // Its reasoning effort ("" is the CLI's default).
  private effort: string | null = null;
  private launchedMode: string | null = null;
  private modeRequest: { id: string; mode: string } | null = null;
  private relaunchWhenIdle = false;
  private lastInfo = "";

  constructor(private make: MakeProc, private opts: OwnerOptions = {}) {
    this._sessionId = opts.sessionId ?? null;
  }

  // ---- what views read ----

  get sessionId(): string | null {
    return this._sessionId;
  }

  get subscribers(): number {
    return this.subs.size;
  }

  get busy(): boolean {
    return this.generating || hasRunningJobs(this.jobs);
  }

  get running(): boolean {
    return !!this.proc && this.proc.isRunning();
  }

  get isReleased(): boolean {
    return this.released;
  }

  /** Changes whenever a turn starts or ends: history read before a change may be out of date. */
  get seq(): number {
    return this._seq;
  }

  /** Where the turn under way began in the transcript; history read for a newcomer stops here. */
  get turnStartLine(): number | null {
    return this.turn ? this.turn.startLine : null;
  }

  get turnInProgress(): boolean {
    return !!this.turn;
  }

  /** A waiting message can be sent now, into the reply under way ("Send now"). */
  get canSteer(): boolean {
    return this.generating && !!this.proc && this.proc.isRunning() && !!this.proc.canSteer?.();
  }

  /** What the conversation's process is really running with (null before it has ever run). */
  get info(): SessionInfo | null {
    const spec = this.procSpec || this.lastSpec;
    if (!spec && !this.mode) return null;
    const effort = this.effort ?? spec?.effort;
    return {
      permissionMode: normalizeMode(this.mode ?? spec?.permissionMode),
      ...(effort ? { effort } : {}),
      ...(this.model ? { model: this.model } : {}),
      ...(spec ? { model: this.model || spec.model, agent: spec.agent || "" } : {}),
    };
  }

  /** Tell every view what the conversation runs with, when that changes. */
  private announceInfo(): void {
    const info = this.info;
    if (!info) return;
    const key = JSON.stringify(info);
    if (key === this.lastInfo) return;
    this.lastInfo = key;
    this.broadcast({ type: "hyo_session_info", ...info } satisfies OwnerNotice);
  }

  /**
   * Change the conversation's permission mode, from any view. Claude changes
   * it in place where it can; a mode it can only start in (Never ask, for a
   * process launched asking) takes a fresh process, once nothing is running,
   * which carries on the conversation. Every view shows the new mode.
   */
  setPermissionMode(mode: string): void {
    const m = normalizeMode(mode);
    this.mode = m;
    if (this.lastSpec) this.lastSpec = { ...this.lastSpec, permissionMode: m };
    if (this.procSpec) this.procSpec = { ...this.procSpec, permissionMode: m };
    if (this.proc && this.proc.isRunning() && m !== this.launchedMode) {
      const id = this.proc.setPermissionMode?.(m);
      if (id) this.modeRequest = { id, mode: m };
      else this.relaunch();
    }
    this.announceInfo();
  }

  /**
   * Change the conversation's model, from any view. The model is fixed when
   * Claude starts, so the conversation carries on in a fresh process on the
   * new model: now if nothing is running, else once it's done. Every view
   * shows the new model.
   */
  setModel(model: string): void {
    if (!model) return;
    this.model = model;
    if (this.lastSpec) this.lastSpec = { ...this.lastSpec, model };
    if (this.proc && this.proc.isRunning() && this.procSpec && this.procSpec.model !== model) this.relaunch();
    this.announceInfo();
  }

  /**
   * Change the conversation's reasoning effort, from any view. Like the
   * model it's set when Claude starts, so the conversation carries on in a
   * fresh process with it: now if nothing is running, else once it's done.
   */
  setEffort(effort: string): void {
    if (!effort) return;
    this.effort = effort;
    if (this.lastSpec) this.lastSpec = { ...this.lastSpec, effort };
    if (this.proc && this.proc.isRunning() && this.procSpec && (this.procSpec.effort || "") !== effort) this.relaunch();
    this.announceInfo();
  }

  /** A fresh process for the conversation now, or as soon as nothing is running. */
  private relaunch(): void {
    if (!this.busy && !this.queue.length) this.stopProc();
    else this.relaunchWhenIdle = true;
  }

  // ---- subscribing ----

  /** Start receiving every event, caught up on what's under way. Returns the subscriber id. */
  subscribe(sub: Subscriber): string {
    const id = `s${this.nextSub++}`;
    this.subs.set(id, sub);
    this.released = false;
    this.cancelGrace();
    const running = jobList(this.jobs);
    if (running.length) {
      sub.onEvent({
        type: "system",
        subtype: "background_tasks_changed",
        tasks: running.map((j) => ({ task_id: j.id, description: j.title, task_type: "local_agent" })),
      });
    }
    const info = this.info;
    if (info) sub.onEvent({ type: "hyo_session_info", ...info } satisfies OwnerNotice);
    const replay = this.replay();
    if (replay) sub.onEvent(replay);
    sub.onEvent(this.asksOpen(!this.turn));
    return id;
  }

  /** What someone opening the conversation now needs to see, or null if nothing's going on. */
  private replay(): ReplayNotice | null {
    const t = this.turn;
    const inTurn = new Set<unknown>();
    if (t) {
      for (const event of t.events) {
        const e = asObject(event);
        if (e?.type === "control_request" && e.request_id) inTurn.add(e.request_id);
      }
    }
    const asks = [...this.openAsks.entries()].filter(([id]) => !inTurn.has(id)).map(([, e]) => e);
    const steering = this.steers.filter((s) => !s.turnStarted);
    if (!t && !this.queue.length && !steering.length && !asks.length) return null;
    const steerable = this.canSteer;
    return {
      type: "hyo_replay",
      turn: t ? { qid: t.qid, text: t.text, selfStarted: !!t.selfStarted, events: [...t.events] } : null,
      // Sent with "Send now" and on their way first, then the ones still waiting.
      queued: [
        ...steering.map((s) => ({ qid: s.qid, text: s.text, steering: true as const })),
        ...this.queue.filter((q) => !q.silent).map((q) => ({ qid: q.qid, text: q.text, steerable })),
      ],
      asks,
    };
  }

  /** Stop receiving events. Never stops the process or a turn. */
  detach(id: string): void {
    this.subs.delete(id);
    this.maybeRelease();
  }

  private broadcast(e: unknown, except?: string): void {
    for (const [id, s] of [...this.subs]) {
      if (id === except) continue;
      try {
        s.onEvent(e);
      } catch (err) {
        console.error("[hyo] A conversation view failed to take an event:", err);
      }
    }
  }

  /** The asks still waiting on an answer, so every view can drop any it shows that aren't. */
  private asksOpen(turnOver = false): OwnerNotice {
    return { type: "hyo_asks_open", ids: [...this.openAsks.keys()], ...(turnOver ? { turnOver: true } : {}) };
  }

  private announceAsks(turnOver = false): void {
    this.broadcast(this.asksOpen(turnOver));
  }

  // ---- sending ----

  /**
   * A message for the conversation. Starts the process if there isn't one,
   * swaps it first if it was started with different arguments and nothing
   * is running, and holds the message while a turn is under way so turns
   * never interleave. Every view is told what was said (or that it's
   * waiting). `qid` is the sender's id for this message.
   */
  send(from: string, spec: OwnerSpec, content: UserContent, qid?: string, opts: { silent?: boolean } = {}): string {
    const item: QueuedSend = { qid: qid || genQid(), from, spec, content, text: displayText(content), ...(opts.silent ? { silent: true } : {}) };
    this.cancelGrace();
    if (this.generating) {
      this.queue.push(item);
      if (!item.silent) this.broadcast({ type: "hyo_queued", qid: item.qid, text: item.text, steerable: this.canSteer } satisfies OwnerNotice);
      return item.qid;
    }
    this.dispatch(item);
    return item.qid;
  }

  /**
   * "Send now" on a waiting message: it goes to Claude straight away, into
   * the reply under way, instead of after it. Every view shows it on its way
   * (`hyo_steering`) until Claude takes it in (see `steerTakenIn`). Returns
   * false, changing nothing, if it isn't waiting any more (it already went,
   * from this view or another) or there's no reply to steer.
   */
  sendNow(qid: string): boolean {
    const at = this.queue.findIndex((q) => q.qid === qid && !q.silent);
    if (at < 0 || !this.canSteer) return false;
    const [item] = this.queue.splice(at, 1);
    const steer: SteerSend = { ...item, uuid: genUuid() };
    this.steers.push(steer);
    this.broadcast({ type: "hyo_steering", qid: item.qid } satisfies OwnerNotice);
    this.proc!.sendUserMessage(item.content, { uuid: steer.uuid });
    return true;
  }

  /**
   * Claude took in a message sent with "Send now" (its echo, or the
   * command_lifecycle event saying it started, whichever comes first). Mid-
   * reply, every view shows it there and the reply carries on below it.
   */
  private steerTakenIn(uuid: string): void {
    const at = this.steers.findIndex((s) => s.uuid === uuid);
    if (at < 0) return;
    const [s] = this.steers.splice(at, 1);
    // Its own turn was started when the reply before it ended.
    if (s.turnStarted) return;
    if (!this.generating) {
      this.beginTurn(s);
      return;
    }
    const told: OwnerNotice = { type: "hyo_steered", qid: s.qid, text: s.text };
    this.record(told);
    this.broadcast(told);
  }

  /**
   * Messages sent with "Send now" that Claude never took in (its process
   * ended first): back to the front of the queue, in the order they went,
   * and every view shows them waiting again.
   */
  private steerCancelled(uuid: string): void {
    const at = this.steers.findIndex((s) => s.uuid === uuid);
    if (at < 0) return;
    const [{ uuid: _u, turnStarted, ...item }] = this.steers.splice(at, 1);
    this.queue.unshift(item);
    // Claude dropped it before starting it: the turn begun for it never ran.
    const ownTurn = !!turnStarted && this.turn?.qid === item.qid;
    if (ownTurn) {
      this.generating = false;
      this.turn = null;
      this._seq++;
    }
    this.broadcast({ type: "hyo_queued", qid: item.qid, text: item.text, steerable: this.canSteer } satisfies OwnerNotice);
    if (ownTurn) {
      const next = this.queue.shift();
      if (next) this.dispatch(next);
    }
  }

  private returnSteers(): void {
    if (!this.steers.length) return;
    const back: QueuedSend[] = this.steers.map(({ uuid: _u, turnStarted: _t, ...item }) => item);
    this.steers = [];
    this.queue.unshift(...back);
    for (const item of back) this.broadcast({ type: "hyo_queued", qid: item.qid, text: item.text, steerable: false } satisfies OwnerNotice);
  }

  private dispatch(item: QueuedSend): void {
    let spec = item.spec;
    const base = this.procSpec || this.lastSpec;
    if (spec.adopt && base) {
      spec = { ...spec, model: base.model, agent: base.agent, effort: base.effort };
    }
    // A conversation keeps its permission mode and model whichever view
    // sends; they change only when someone changes them (setPermissionMode,
    // setModel).
    if (this.mode) spec = { ...spec, permissionMode: this.mode };
    if (this.model) spec = { ...spec, model: this.model };
    if (this.effort) spec = { ...spec, effort: this.effort };
    if (this.proc && this.proc.isRunning() && this.procSpec && specKey(this.procSpec) !== specKey(spec) && !this.busy) {
      this.stopProc();
    }
    if (!this.proc || !this.proc.isRunning()) {
      if (!this.start(spec)) {
        this.drop([item, ...this.queue.splice(0)], "refused");
        return;
      }
    }
    this.beginTurn(item);
    this.proc!.sendUserMessage(item.content);
  }

  /** A turn starts with this message: every view shows it sent, with the reply to come. */
  private beginTurn(item: QueuedSend): void {
    this.cancelIdle();
    this.generating = true;
    this._seq++;
    this.turn = { qid: item.qid, text: item.text, startLine: this.lines(), events: [] };
    this.broadcast({ type: "hyo_user_message", qid: item.qid, text: item.text, ...(item.silent ? { silent: true as const } : {}) } satisfies OwnerNotice);
  }

  private lines(): number | null {
    if (!this._sessionId || !this.opts.transcriptLines) return null;
    try {
      return this.opts.transcriptLines(this._sessionId);
    } catch {
      return null;
    }
  }

  /** Messages that will never go: everyone stops showing them as waiting. */
  private drop(items: QueuedSend[], reason: "refused" | "stopped"): void {
    if (!items.length) return;
    this.broadcast({ type: "hyo_queue_dropped", qids: items.map((i) => i.qid), reason } satisfies OwnerNotice);
  }

  private start(spec: OwnerSpec): boolean {
    if (this.opts.lock && !this.opts.lock.acquire()) {
      for (const s of this.subs.values()) {
        s.onError?.("The main chat is already running in another copy of Obsidian on this computer. Use that one, or quit it and try again.");
        s.onEvent({ type: "hyo_owner_refused" } satisfies OwnerNotice);
      }
      return false;
    }
    // Carry on the conversation the owner has been running, if it knows one.
    const sessionId = spec.sessionId ?? this._sessionId;
    const full: OwnerSpec = { ...spec, sessionId, resume: spec.sessionId ? !!spec.resume : !!this._sessionId || !!spec.resume };
    const proc = this.make(full, {
      onMessage: (e) => this.onMessage(proc, e),
      onError: (e) => {
        if (this.proc !== proc) return;
        for (const s of this.subs.values()) s.onError?.(e);
      },
      onClose: (code) => this.onProcClose(proc, code),
    });
    this.proc = proc;
    this.procSpec = full;
    this.lastSpec = full;
    this.procStartedAt = Date.now();
    this.launchedMode = normalizeMode(full.permissionMode);
    if (!this.mode) this.mode = this.launchedMode;
    if (!this.model) this.model = full.model;
    if (!this.effort && full.effort) this.effort = full.effort;
    this.relaunchWhenIdle = false;
    this.modeRequest = null;
    proc.spawn();
    this.announceInfo();
    return true;
  }

  private onProcClose(proc: ProcLike, code: number | null): void {
    // A process we stopped or swapped on purpose: stopProc let go of it first,
    // so its exit (SIGTERM, code 143) reaches no view.
    if (this.proc !== proc) return;
    const quick = Date.now() - this.procStartedAt < CRASH_LOOP_MS;
    this.proc = null;
    this.procSpec = null;
    if (this.generating) this._seq++;
    this.generating = false;
    this.turn = null;
    this.jobs = {};
    this.openAsks.clear();
    this.announceAsks(true);
    this.opts.lock?.release();
    for (const s of [...this.subs.values()]) s.onClose?.(code);
    // Sent with "Send now" but never taken in: they wait again, first.
    this.returnSteers();
    // Messages still waiting: start again for them, unless it just died on
    // starting (it would only die again).
    const next = this.queue.shift();
    if (next) {
      if (quick && code !== 0) this.drop([next, ...this.queue.splice(0)], "stopped");
      else this.dispatch(next);
    }
    this.maybeRelease();
  }

  private onMessage(proc: ProcLike, event: unknown): void {
    if (this.proc !== proc) return;
    // Read from as it's checked; passed on to every view as it came.
    const e = asObject(event);
    // Claude's echo of a message written to it (--replay-user-messages). Every
    // view already shows the message from the owner's own announcements, so
    // the echo itself never reaches a view: it only says when Claude took in
    // one sent with "Send now".
    if (e?.type === "user" && e.isReplay) {
      if (typeof e.uuid === "string") this.steerTakenIn(e.uuid);
      return;
    }
    // Newer CLIs also say when a message they were holding starts; a batch
    // of held messages is taken in together, echoed as one.
    if (e?.type === "command_lifecycle" && typeof e.command_uuid === "string" && this.steers.length) {
      if (e.state === "started" || e.state === "completed") this.steerTakenIn(e.command_uuid);
      else if (e.state === "cancelled") this.steerCancelled(e.command_uuid);
    }
    if (e?.type === "system") {
      const sid = str(e.session_id);
      if (e.subtype === "init" && sid && sid !== this._sessionId) {
        this._sessionId = sid;
        this.opts.onSessionId?.(this, sid);
      }
      const next = applyJobEvent(this.jobs, e);
      if (next) this.jobs = next;
    }
    // What Claude reports its permission mode is, and how a change went.
    if (e?.type === "system" && typeof e.permissionMode === "string" && (e.subtype === "init" || e.subtype === "status")) {
      const reported = normalizeMode(e.permissionMode);
      if (!this.modeRequest || this.modeRequest.mode === reported) {
        this.mode = reported;
        if (this.procSpec) this.procSpec = { ...this.procSpec, permissionMode: reported };
        if (this.lastSpec) this.lastSpec = { ...this.lastSpec, permissionMode: reported };
      }
    }
    const response = asObject(e?.response);
    if (e?.type === "control_response" && this.modeRequest && response?.request_id === this.modeRequest.id) {
      const asked = this.modeRequest.mode;
      this.modeRequest = null;
      // Claude can't switch to it in place: start a fresh process in it.
      if (response.subtype === "error") this.relaunch();
      else this.mode = asked;
    }
    const requestId = str(e?.request_id);
    if (e?.type === "control_request" && requestId && asObject(e.request)?.subtype === "can_use_tool") {
      this.openAsks.set(requestId, e);
      this.answered.delete(requestId);
    }
    // Claude withdrew an ask (the turn was stopped while it waited).
    const withdrawn = e?.type === "control_cancel_request" && !!requestId && this.openAsks.delete(requestId);
    // A turn Claude starts itself (a job finished) is a turn under way too.
    if (!this.generating && isMainContent(e)) {
      this.generating = true;
      this._seq++;
      this.cancelIdle();
      this.turn = { selfStarted: true, startLine: this.lines(), events: [] };
    }
    this.record(event);
    this.broadcast(event);
    if (e?.type === "system" || e?.type === "control_response") this.announceInfo();
    if (withdrawn) this.announceAsks();
    if (e?.type === "result" && !isSidechain(e)) {
      this.generating = false;
      this.turn = null;
      this._seq++;
      // Once the turn is over, nothing of its own can still be waiting on an
      // answer (it was stopped, or Claude moved on). A background job's ask
      // lives on until it's answered or the job ends.
      for (const [id, ask] of this.openAsks) if (!asObject(ask.request)?.agent_id) this.openAsks.delete(id);
      this.announceAsks(true);
      try {
        this.opts.onTurnEnd?.(this);
      } catch (err) {
        console.error("[hyo] A turn-end listener failed:", err);
      }
      // A message sent with "Send now" whose turn this was is done with.
      this.steers = this.steers.filter((s) => !s.turnStarted);
      // The reply ended before Claude took in a message sent with "Send
      // now" (it had no steps left, only writing). Claude answers it next, by
      // itself: its turn starts now, and it is never written a second time.
      const held = this.steers[0];
      if (held) {
        held.turnStarted = true;
        this.beginTurn(held);
        return;
      }
      const next = this.queue.shift();
      if (next) this.dispatch(next);
      else this.whenQuiet();
    } else if (e?.type === "system" && !this.busy) {
      this.whenQuiet();
    }
  }

  /** Keep the turn's events for a newcomer, without every streamed fragment of a finished message. */
  private record(e: unknown): void {
    const t = this.turn;
    if (!t) return;
    const typeOf = (x: unknown): unknown => asObject(x)?.type;
    if (typeOf(e) === "assistant" && !isSidechain(e)) {
      // The complete message carries everything its fragments did.
      let i = t.events.length - 1;
      while (i >= 0) {
        const x = t.events[i];
        if (!isSidechain(x) && (typeOf(x) === "assistant" || typeOf(x) === "user")) break;
        i--;
      }
      const tail = t.events.slice(i + 1).filter((x) => !(typeOf(x) === "stream_event" && !isSidechain(x)));
      t.events = [...t.events.slice(0, i + 1), ...tail];
    }
    t.events.push(e);
    if (t.events.length > MAX_REPLAY_EVENTS) {
      const at = t.events.findIndex((x) => typeOf(x) === "stream_event");
      t.events.splice(at >= 0 ? at : 0, 1);
    }
  }

  // ---- answering ----

  /** A permission, question or plan answered in one view: answered once, and everyone's told. */
  permission(
    from: string,
    requestId: string,
    behavior: PermissionBehavior,
    toolName?: string,
    updatedInput?: Record<string, unknown>,
    destination?: string
  ): boolean {
    if (this.answered.has(requestId)) return false;
    this.answered.add(requestId);
    this.openAsks.delete(requestId);
    this.proc?.sendPermissionResponse(requestId, behavior, toolName, updatedInput, destination);
    const told: OwnerNotice = { type: "hyo_permission_answered", requestId, behavior };
    this.record(told);
    this.broadcast(told, from);
    return true;
  }

  interrupt(): void {
    this.proc?.sendInterrupt();
  }

  /**
   * Stop the process so the next message starts a fresh one (after a Claude
   * update or sign-in, a repaired conversation, a different agent). Refused
   * while a turn or background job is running; returns whether it stopped.
   */
  restart(): boolean {
    if (this.busy) return false;
    this.stopProc();
    return true;
  }

  /** Obsidian is closing: stop for good. */
  shutdown(): void {
    this.cancelGrace();
    this.cancelIdle();
    this.stopProc();
    this.subs.clear();
    this.queue = [];
    this.released = true;
  }

  private stopProc(): void {
    // Anything sent with "Send now" that the process never took in waits again.
    this.returnSteers();
    const p = this.proc;
    this.proc = null;
    this.procSpec = null;
    this.generating = false;
    this.turn = null;
    this.jobs = {};
    this.openAsks.clear();
    this.announceAsks(true);
    this.opts.lock?.release();
    try {
      p?.stop();
    } catch {
      /* already gone */
    }
  }

  // ---- letting go ----

  /** Nothing is running: stop an idle process after a long quiet spell, and let go if nobody's watching. */
  private whenQuiet(): void {
    if (this.busy || this.queue.length) return;
    if (this.relaunchWhenIdle) {
      this.relaunchWhenIdle = false;
      this.stopProc();
    }
    const idleMs = this.opts.procIdleMs ?? DEFAULT_PROC_IDLE_MS;
    if (!this.opts.keep && idleMs > 0 && this.proc && !this.idleTimer) {
      this.idleTimer = unref(
        window.setTimeout(() => {
          this.idleTimer = null;
          if (!this.busy && !this.queue.length && !this.openAsks.size) this.stopProc();
        }, idleMs)
      );
    }
    this.maybeRelease();
  }

  private maybeRelease(): void {
    if (this.opts.keep || this.released || this.subs.size > 0 || this.busy || this.queue.length || this.graceTimer) return;
    const ms = this.opts.graceMs ?? DEFAULT_GRACE_MS;
    const go = () => {
      this.graceTimer = null;
      if (this.subs.size > 0 || this.busy || this.queue.length) return;
      this.release();
    };
    if (ms <= 0) go();
    else this.graceTimer = unref(window.setTimeout(go, ms));
  }

  private release(): void {
    this.released = true;
    this.cancelIdle();
    this.stopProc();
    try {
      this.opts.onRelease?.(this);
    } catch (err) {
      console.error("[hyo] Letting go of a conversation failed:", err);
    }
  }

  private cancelGrace(): void {
    if (this.graceTimer) window.clearTimeout(this.graceTimer);
    this.graceTimer = null;
  }

  private cancelIdle(): void {
    if (this.idleTimer) window.clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }
}

/** The main chat is one owner like any other, kept for good. */
export class MainChatOwner extends SessionOwner {
  constructor(make: MakeProc, lock?: LockOps, opts: OwnerOptions = {}) {
    super(make, { ...opts, lock, keep: true });
  }
}

// ---- The lock between copies of Hyo on one Mac -----------------------------

export interface LockRecord {
  pid: number;
}

/** Another live process holds this lock. */
export function lockHeldByOther(rec: LockRecord | null, myPid: number, alive: (pid: number) => boolean): boolean {
  return !!rec && rec.pid !== myPid && alive(rec.pid);
}

/** A lock file next to Hyo's other per-machine state (~/.hyo). Desktop only. */
export function fileLock(file: string, pid: number = process.pid): LockOps {
  const fs = nodeFs();
  const path = nodePath();
  const alive = (p: number) => {
    try {
      process.kill(p, 0);
      return true;
    } catch (e) {
      return errorCode(e) === "EPERM";
    }
  };
  // The lock file as written: `{ "pid": … }`. Anything else holds no lock.
  const read = (): LockRecord | null => {
    const rec = asObject(JSON.parse(fs.readFileSync(file, "utf8")));
    return rec && typeof rec.pid === "number" ? { pid: rec.pid } : null;
  };
  return {
    acquire() {
      let rec: LockRecord | null = null;
      try {
        rec = read();
      } catch {
        /* no lock */
      }
      if (lockHeldByOther(rec, pid, alive)) return false;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify({ pid }));
      } catch {
        /* can't write it: carry on unlocked rather than refuse */
      }
      return true;
    },
    release() {
      try {
        const rec = read();
        if (rec?.pid === pid) fs.unlinkSync(file);
      } catch {
        /* already gone */
      }
    },
  };
}

// ---- One owner per conversation on this Mac --------------------------------

export interface OwnerFactory {
  make: MakeProc;
  /** The main chat's lock for a working directory. */
  mainLock?: (cwd: string) => LockOps | undefined;
  transcriptLines?: (cwd: string, sessionId: string) => number | null;
  graceMs?: number;
  procIdleMs?: number;
}

const owners = new Map<string, SessionOwner>();
let factory: OwnerFactory | null = null;
const turnListeners = new Set<(cwd: string, owner: SessionOwner) => void>();
const madeListeners = new Set<(cwd: string, sessionId: string, owner: SessionOwner) => void>();
let traceSink: ((msg: string) => void) | null = null;

/**
 * Where a view's subscription going missing is written down (the desktop's
 * ~/.hyo/sync.log, set by the plugin). Null: nowhere (mobile, tests).
 */
export function setSyncTrace(fn: ((msg: string) => void) | null): void {
  traceSink = fn;
}

/** Leave a line in the sync trace. Never throws. */
export function syncTrace(msg: string): void {
  try {
    traceSink?.(msg);
  } catch {
    /* tracing must never break a conversation */
  }
}

/**
 * Hear every owner made for a conversation (a phone starting one the Mac's
 * panels had let go of, say), so every view showing that conversation can
 * subscribe to it before its first message goes.
 */
export function onOwnerMade(fn: (cwd: string, sessionId: string, owner: SessionOwner) => void): () => void {
  madeListeners.add(fn);
  return () => {
    madeListeners.delete(fn);
  };
}

const keyOf = (cwd: string, sessionId: string) => `${cwd}\u0000${sessionId}`;
const mainKey = (cwd: string) => `${cwd}\u0000\u0000main`;

/** Set once by the plugin (desktop) with the real Claude process factory. Null clears it. */
export function setSessionOwnerFactory(f: OwnerFactory | null): void {
  factory = f;
}

function optionsFor(cwd: string, sessionId: string | null): OwnerOptions {
  return {
    sessionId,
    transcriptLines: factory?.transcriptLines ? (sid) => factory!.transcriptLines!(cwd, sid) : undefined,
    graceMs: factory?.graceMs,
    procIdleMs: factory?.procIdleMs,
    onTurnEnd: (o) => {
      for (const l of [...turnListeners]) {
        try {
          l(cwd, o);
        } catch (e) {
          console.error("[hyo] A turn listener failed:", e);
        }
      }
    },
    onSessionId: (o, sid) => {
      // Findable by the id Claude reports too (a conversation forked on resume).
      if (!o.isReleased && !owners.has(keyOf(cwd, sid)) && [...owners.values()].includes(o)) owners.set(keyOf(cwd, sid), o);
    },
    onRelease: (o) => {
      for (const [k, v] of [...owners]) if (v === o) owners.delete(k);
    },
  };
}

/** The main chat's owner for a working directory (made on first use). */
export function mainChatOwner(cwd: string): SessionOwner | null {
  let o = owners.get(mainKey(cwd));
  if (!o && factory) {
    const base = optionsFor(cwd, null);
    o = new MainChatOwner(factory.make, factory.mainLock?.(cwd), { ...base, onSessionId: undefined, onRelease: undefined });
    owners.set(mainKey(cwd), o);
  }
  return o || null;
}

/** The owner of one conversation, made on first use (null without a factory: mobile, tests). */
export function sessionOwner(cwd: string, sessionId: string): SessionOwner | null {
  if (!sessionId) return null;
  let o = owners.get(keyOf(cwd, sessionId));
  if (o && o.isReleased) {
    owners.delete(keyOf(cwd, sessionId));
    o = undefined;
  }
  if (!o && factory) {
    const made = new SessionOwner(factory.make, optionsFor(cwd, sessionId));
    owners.set(keyOf(cwd, sessionId), made);
    o = made;
    for (const l of [...madeListeners]) {
      try {
        l(cwd, sessionId, made);
      } catch (e) {
        console.error("[hyo] An owner listener failed:", e);
      }
    }
  }
  return o || null;
}

/** The owner of a conversation if there is one, without making it. */
export function findSessionOwner(cwd: string, sessionId: string): SessionOwner | null {
  const o = owners.get(keyOf(cwd, sessionId));
  return o && !o.isReleased ? o : null;
}

/** How many conversations have an owner right now (main chats included). */
export function ownerCount(): number {
  return new Set(owners.values()).size;
}

/** Hear every turn that ends, in any conversation (the gateway refreshes the phone's Open rows). */
export function onTurnEnded(fn: (cwd: string, owner: SessionOwner) => void): () => void {
  turnListeners.add(fn);
  return () => {
    turnListeners.delete(fn);
  };
}

/** Restart every idle process (Claude was updated). Busy ones swap on their next message. */
export function restartIdleOwners(): void {
  for (const o of new Set(owners.values())) o.restart();
}

/** Obsidian is closing: every conversation's process stops. */
export function shutdownSessionOwners(): void {
  for (const o of new Set(owners.values())) o.shutdown();
  owners.clear();
}

// ---- The desktop panel's side ----------------------------------------------

/**
 * ClaudeTransport's shape for a desktop tab: it subscribes to the
 * conversation's owner instead of starting a process. `stop()` detaches; the
 * process carries on.
 */
export class OwnerTransport implements ProcLike {
  private sub: string | null = null;
  private specFor: () => OwnerSpec;

  constructor(
    readonly owner: SessionOwner,
    spec: OwnerSpec | (() => OwnerSpec),
    private on: ProcEvents
  ) {
    this.specFor = typeof spec === "function" ? spec : () => spec;
  }

  spawn(): void {
    if (this.sub) return;
    this.sub = this.owner.subscribe({
      onEvent: (e) => this.on.onMessage(e),
      onError: (e) => this.on.onError(e),
      onClose: (code) => this.on.onClose(code),
    });
  }

  sendUserMessage(content: UserContent, opts: { qid?: string; silent?: boolean } = {}): void {
    if (!this.sub) this.spawn();
    this.owner.send(this.sub!, this.specFor(), content, opts.qid, { silent: opts.silent });
  }

  sendPermissionResponse(requestId: string, behavior: PermissionBehavior, toolName?: string, updatedInput?: Record<string, unknown>): void {
    if (!this.sub) this.spawn();
    this.owner.permission(this.sub!, requestId, behavior, toolName, updatedInput);
  }

  sendInterrupt(): void {
    this.owner.interrupt();
  }

  /** "Send now" on a waiting message: into the reply under way (every view shows it). */
  sendNow(qid: string): boolean {
    return this.owner.sendNow(qid);
  }

  stop(): void {
    if (this.sub) this.owner.detach(this.sub);
    this.sub = null;
  }

  /** Ask for a fresh process on the next message (see SessionOwner.restart). */
  restartProcess(): boolean {
    return this.owner.restart();
  }

  /** Change the conversation's permission mode (every view shows it). */
  setPermissionMode(mode: string): void {
    this.owner.setPermissionMode(mode);
  }

  /** Change the conversation's model (every view shows it). */
  setModel(model: string): void {
    this.owner.setModel(model);
  }

  /** Change the conversation's reasoning effort (every view shows it). */
  setEffort(effort: string): void {
    this.owner.setEffort(effort);
  }

  isRunning(): boolean {
    return !!this.sub;
  }
}

/** The main chat's transport is the same thing. */
export const MainChatTransport = OwnerTransport;

// ---- The gateway's side -----------------------------------------------------

export interface GatewayClientSink {
  send: (obj: unknown) => void;
  /** The socket is still open. */
  isOpen?: () => boolean;
}

/** What a phone's prompt asks its conversation to run with, as read from the message. */
export interface PhonePrompt {
  model?: string;
  effort?: string;
  /** The mode the phone has for this conversation ("" if it sent none). */
  permissionMode: string;
  agent?: string;
  appendSystemPrompt?: string;
  /** Older phones send only this: Ask first on or off. */
  askFirst?: boolean;
}

function phonePrompt(m: JsonObject): PhonePrompt {
  return {
    model: str(m.model),
    effort: str(m.effort),
    permissionMode: str(m.permissionMode) ?? "",
    agent: str(m.agent),
    appendSystemPrompt: str(m.appendSystemPrompt),
    askFirst: typeof m.askFirst === "boolean" ? m.askFirst : undefined,
  };
}

/** An answer from the phone; anything it doesn't recognise allows once, as the CLI transport treats it. */
function permissionBehavior(v: unknown): PermissionBehavior {
  return v === "deny" || v === "allow_always" ? v : "allow";
}

export interface GatewaySessionContext {
  cwd: string;
  /** The spec a phone message asks for (its model, agent, ask-first and persona). */
  specFor: (m: PhonePrompt, sessionId: string | null) => OwnerSpec;
  /** A fresh conversation id, for a phone that didn't send one. */
  mintId: () => string;
  /** "Always allow" on the phone also goes on the phone's own allowlist. */
  allowOnPhone?: (toolName: string) => void;
}

/** One of the phone's open conversations, subscribed to its owner. */
interface PhoneTab {
  tabId: string;
  owner: SessionOwner;
  sub: string;
  ws: object | null;
  sink: GatewayClientSink | null;
  outbox: unknown[];
  grace: number | null;
}

export const PHONE_GRACE_MS = 3 * 60_000;
const MAX_OUTBOX = 5000;
const phoneTabs = new Map<string, PhoneTab>();

function phoneEmit(pt: PhoneTab, obj: unknown): void {
  if (pt.sink && (!pt.sink.isOpen || pt.sink.isOpen())) {
    try {
      pt.sink.send(obj);
      return;
    } catch {
      /* fall through to holding it */
    }
  }
  pt.outbox.push(obj);
  if (pt.outbox.length > MAX_OUTBOX) pt.outbox.splice(0, pt.outbox.length - MAX_OUTBOX);
}

function bindPhone(pt: PhoneTab, ws: object, sink: GatewayClientSink): void {
  pt.ws = ws;
  pt.sink = sink;
  if (pt.grace) window.clearTimeout(pt.grace);
  pt.grace = null;
  const held = pt.outbox;
  pt.outbox = [];
  for (const o of held) phoneEmit(pt, o);
}

function dropPhoneTab(tabId: string): void {
  const pt = phoneTabs.get(tabId);
  if (!pt) return;
  if (pt.grace) window.clearTimeout(pt.grace);
  phoneTabs.delete(tabId);
  pt.owner.detach(pt.sub);
}

/** Subscribe one of the phone's tabs to a conversation's owner (once; a reconnect rebinds it). */
function phoneTabFor(tabId: string, owner: SessionOwner, ws: object, sink: GatewayClientSink): PhoneTab {
  const have = phoneTabs.get(tabId);
  if (have && have.owner === owner && !owner.isReleased) {
    if (have.ws !== ws || !have.sink) bindPhone(have, ws, sink);
    return have;
  }
  if (have) dropPhoneTab(tabId);
  const pt: PhoneTab = { tabId, owner, sub: "", ws, sink, outbox: [], grace: null };
  phoneTabs.set(tabId, pt);
  pt.sub = owner.subscribe({
    onEvent: (event) => phoneEmit(pt, { type: "stream", tabId, event }),
    // The process ended; the phone stays subscribed and the next message starts another.
    onClose: (code) => phoneEmit(pt, { type: "gateway", subtype: "tab_closed", tabId, code, subscribed: true }),
    onError: (error) => phoneEmit(pt, { type: "gateway", subtype: "error", tabId, error }),
  });
  return pt;
}

function ownerFor(ctx: GatewaySessionContext, tabId: string, sessionId: string | null): SessionOwner | null {
  if (tabId === MAIN_CHAT_WIRE_ID) return mainChatOwner(ctx.cwd);
  return sessionId ? sessionOwner(ctx.cwd, sessionId) : null;
}

/** Subscribe a phone tab to a conversation now (opening it, or the main chat). */
export function gatewayAttach(ctx: GatewaySessionContext, tabId: string, sessionId: string | null, ws: object, sink: GatewayClientSink): boolean {
  const owner = ownerFor(ctx, tabId, sessionId);
  if (!owner) return false;
  phoneTabFor(tabId, owner, ws, sink);
  return true;
}

/**
 * A phone message about a conversation (it carries a tabId). The phone's
 * conversations attach to the Mac's owners; the phone never gets a process
 * of its own, and its `stop` only detaches. Returns false for a message
 * that isn't about a conversation. `reattach` is answered here in full.
 */
export function gatewaySession(message: unknown, ws: object, sink: GatewayClientSink, ctx: GatewaySessionContext): boolean {
  const m = asObject(message);
  if (!m) return false;
  const tabId: string | undefined = typeof m.tabId === "string" ? m.tabId : undefined;
  switch (m.type) {
    case "reattach": {
      const ids: string[] = Array.isArray(m.tabIds)
        ? (m.tabIds as unknown[]).filter((id): id is string => typeof id === "string")
        : tabId
          ? [tabId]
          : [];
      const attached: string[] = [];
      const gone: string[] = [];
      for (const id of ids) {
        const pt = phoneTabs.get(id);
        if (pt && !pt.owner.isReleased) {
          bindPhone(pt, ws, sink);
          attached.push(id);
        } else if (id === MAIN_CHAT_WIRE_ID && gatewayAttach(ctx, id, null, ws, sink)) {
          attached.push(id);
        } else {
          if (pt) dropPhoneTab(id);
          gone.push(id);
        }
      }
      sink.send({ type: "gateway", subtype: "reattached", attached, gone });
      return true;
    }
    case "attach": {
      if (!tabId) return true;
      const sid = typeof m.sessionId === "string" && m.sessionId ? m.sessionId : null;
      if (!gatewayAttach(ctx, tabId, sid, ws, sink)) {
        sink.send({ type: "gateway", subtype: "error", tabId, error: "Hyo on your Mac isn't ready to open that conversation. Open Hyo on the Mac and try again." });
      }
      return true;
    }
    case "prompt": {
      if (!tabId) return true;
      let sid: string | null = typeof m.sessionId === "string" && m.sessionId ? m.sessionId : null;
      if (tabId !== MAIN_CHAT_WIRE_ID && !sid) sid = phoneTabs.get(tabId)?.owner.sessionId || ctx.mintId();
      const owner = ownerFor(ctx, tabId, sid);
      if (!owner) {
        sink.send({ type: "gateway", subtype: "error", tabId, error: "Hyo on your Mac isn't ready to run Claude. Open Hyo on the Mac and try again." });
        return true;
      }
      const pt = phoneTabFor(tabId, owner, ws, sink);
      // Every other view of this conversation hears the message through the
      // owner. Written down so a Mac panel that didn't show it can be traced.
      syncTrace(`phone message in ${owner.sessionId || tabId}: ${owner.subscribers - 1} other view(s) listening`);
      const content: unknown[] = isBlockList(m.content) && m.content.length ? m.content : [{ type: "text", text: m.text }];
      const specSid = tabId === MAIN_CHAT_WIRE_ID ? str(m.sessionId) || null : sid;
      owner.send(pt.sub, ctx.specFor(phonePrompt(m), specSid), content, typeof m.qid === "string" ? m.qid : undefined, { silent: m.silent === true });
      return true;
    }
    case "permission_response": {
      const pt = tabId ? phoneTabs.get(tabId) : undefined;
      if (!pt || typeof m.requestId !== "string") return true;
      const toolName = str(m.toolName);
      const behavior = permissionBehavior(m.behavior);
      // "Always allow" from the phone lasts for this process and goes on the
      // phone's own list, never into the desktop's rules.
      if (behavior === "allow_always" && toolName) ctx.allowOnPhone?.(toolName);
      pt.owner.permission(pt.sub, m.requestId, behavior, toolName, asObject(m.updatedInput) ?? undefined, "session");
      return true;
    }
    case "interrupt":
      if (tabId) phoneTabs.get(tabId)?.owner.interrupt();
      return true;
    case "send_now":
      // "Send now" on a message waiting in this conversation.
      if (tabId && typeof m.qid === "string") phoneTabs.get(tabId)?.owner.sendNow(m.qid);
      return true;
    case "restart":
      if (tabId) phoneTabs.get(tabId)?.owner.restart();
      return true;
    case "set_effort": {
      if (!tabId || typeof m.effort !== "string" || !m.effort) return true;
      const pt = phoneTabs.get(tabId);
      const sid = typeof m.sessionId === "string" && m.sessionId ? m.sessionId : null;
      (pt?.owner || ownerFor(ctx, tabId, sid))?.setEffort(m.effort);
      return true;
    }
    case "set_model": {
      if (!tabId || typeof m.model !== "string" || !m.model) return true;
      const pt = phoneTabs.get(tabId);
      const sid = typeof m.sessionId === "string" && m.sessionId ? m.sessionId : null;
      (pt?.owner || ownerFor(ctx, tabId, sid))?.setModel(m.model);
      return true;
    }
    case "set_permission_mode": {
      // From the phone, for the conversation in that tab (it may not be
      // subscribed yet: a conversation it just opened).
      if (!tabId || typeof m.mode !== "string") return true;
      const pt = phoneTabs.get(tabId);
      const sid = typeof m.sessionId === "string" && m.sessionId ? m.sessionId : null;
      const owner = pt?.owner || ownerFor(ctx, tabId, sid);
      owner?.setPermissionMode(m.mode);
      return true;
    }
    case "stop":
      if (tabId) dropPhoneTab(tabId);
      return true;
  }
  return false;
}

/** The phone's socket closed: its conversations' events wait a while for it; the processes carry on. */
export function gatewaySessionGone(ws: object, graceMs: number = PHONE_GRACE_MS): void {
  for (const pt of phoneTabs.values()) {
    if (pt.ws !== ws) continue;
    pt.ws = null;
    pt.sink = null;
    if (!pt.grace) {
      const id = pt.tabId;
      pt.grace = unref(window.setTimeout(() => dropPhoneTab(id), graceMs));
    }
  }
}

/** The gateway stopped: the phone's subscriptions end (the processes don't). */
export function gatewaySessionReset(): void {
  for (const id of [...phoneTabs.keys()]) dropPhoneTab(id);
}

/** How many of the phone's tabs are subscribed (tests). */
export function phoneTabCount(): number {
  return phoneTabs.size;
}
