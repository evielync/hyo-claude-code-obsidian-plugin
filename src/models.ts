// Single source of truth for Hyo's built-in model list. Shared by the picker
// (HyoStatusBar) and the Settings default-model dropdown so the two can never
// drift out of sync.
//
// Older generations (Opus 4.7/4.6, Sonnet 4.6) were intentionally removed to
// keep the list clean — they cost the same as the current models and are
// superseded by them. Anyone who wants a specific or older model can add it
// via the picker's "Custom model ID" field, which persists it into the user's
// own list (managed under Settings → Custom models).
import { isRecord } from "./types/json";
export interface ModelOption {
  id: string;
  name: string;
  context: string;
}

// Context windows, verified against GET /v1/models rather than assumed.
// Keyed by ID prefix so dated variants (claude-haiku-4-5-20251001) resolve
// without needing their own entry.
//
// This is the SINGLE source of truth for context size. The picker's display
// label is computed from it below — previously the label and the gauge's limit
// were derived separately, which is how Opus 5 came to be advertised as "1M"
// in the picker while the gauge sized it at 200K.
//
// Only the models actually reachable in Hyo are listed — the four in the
// picker plus Opus 4.7, which is in use via the custom-model field. Anything
// else falls through to the default rule at the bottom of getContextLimit,
// which already handles the "[1m]" convention correctly, so listing further
// models would add names without changing behaviour.
//
// NATIVE_1M means 1M with no suffix, and the "[1m]" suffix is INVALID — the
// API silently falls back to 200K instead of erroring, so a stray suffix must
// be stripped before spawn. Older models where "[1m]" is what *unlocks* 1M are
// deliberately absent: they need the suffix kept, which the default rule does.
const NATIVE_1M = [
  "claude-fable-5",
  "claude-opus-5",
  "claude-opus-4-8",
  "claude-opus-4-7",
  "claude-sonnet-5",
  "claude-haiku-5",
];

// Capped at 200K regardless of any suffix — without this a stray "[1m]" would
// inflate the gauge to 1M and hide a real limit.
const ALWAYS_200K = ["claude-haiku-4-5"];

const DEFAULT_CONTEXT = 200_000;

/** Strip the "[1m]" long-context suffix, leaving the bare model ID. */
export function baseModelId(id: string): string {
  return id.replace(/\[1m\]/g, "");
}

function matches(list: string[], base: string): boolean {
  return list.some((prefix) => base.startsWith(prefix));
}

/** True when the model runs 1M natively and REJECTS the "[1m]" suffix. */
export function isNative1M(modelId: string): boolean {
  return matches(NATIVE_1M, baseModelId(modelId));
}

/**
 * Actual usable context window for a model ID, in tokens.
 *
 * Unknown IDs (anything added via the picker's custom field) fall back to the
 * conservative 200K unless they carry an explicit "[1m]" suffix — better to
 * under-promise than to size the gauge at 1M and let the user sail past a real
 * limit without warning.
 */
export function getContextLimit(modelId: string): number {
  const base = baseModelId(modelId);
  const hasSuffix = modelId.includes("[1m]");

  if (matches(ALWAYS_200K, base)) return 200_000;
  if (matches(NATIVE_1M, base)) return 1_000_000;
  // Everything else — older models and custom IDs alike — reaches 1M only when
  // the "[1m]" suffix is explicitly present.
  return hasSuffix ? 1_000_000 : DEFAULT_CONTEXT;
}

function formatContext(tokens: number): string {
  return tokens >= 1_000_000
    ? `${Math.round(tokens / 1_000_000)}M`
    : `${Math.round(tokens / 1000)}K`;
}

function model(id: string, name: string): ModelOption {
  return { id, name, context: formatContext(getContextLimit(id)) };
}

export const MODEL_OPTIONS: ModelOption[] = [
  model("claude-fable-5-2", "Fable 5.2"),
  model("claude-opus-5-6", "Opus 5.6"),
  model("claude-opus-4-8", "Opus 4.8"),
  model("claude-sonnet-5-6", "Sonnet 5.6"),
  model("claude-haiku-5-5", "Haiku 5.5"),
];

// Reasoning effort — how hard the model works before answering. Paired with
// the model in the picker, the way Claude's own model menu does it.
//
// The CLI has no flag for this; it reads CLAUDE_CODE_EFFORT_LEVEL off the
// process environment, which is why it's applied in claude-transport rather
// than as an argv entry. Values are validated by the CLI against exactly this
// list — anything else is silently ignored and falls back to the default,
// so the picker must never offer a value outside it.
export interface EffortOption {
  id: string;
  name: string;
  desc: string;
}

export const DEFAULT_EFFORT = "medium";

export const EFFORT_OPTIONS: EffortOption[] = [
  { id: "low", name: "Low", desc: "Fastest — for short, simple tasks" },
  { id: "medium", name: "Medium", desc: "Balanced for everyday work" },
  { id: "high", name: "High", desc: "More thorough — intelligence-sensitive work" },
  { id: "max", name: "Max", desc: "Most thorough, slowest, burns limits fastest" },
];

// The oldest Claude Code that runs each model properly. A newer model needs a
// newer CLI. An older one either fails the first message with a 400 ("Claude
// Code 2.1.258 does not support this model; version 2.1.280 or newer is
// required"), or runs it as an unrecognised model: it answers, but auto-compact
// assumes a 200K window and cuts a 1M model short. Checking this up front lets
// Hyo offer the update before either happens.
//
// Keyed by ID prefix, same as the context table. Only list a model once the
// minimum is verified by running the real CLI versions, never guessed.
// Anything not listed has no requirement, so a custom model ID never triggers
// a false nudge.
const MIN_CLAUDE_VERSION: Record<string, string> = {
  "claude-opus-5-5": "2.1.280",
  // 2.1.292 prints "unrecognized_model" for it; 2.1.293 is the first release
  // that knows it (tested 2026-10-14).
  "claude-haiku-5-5": "2.1.293",
  // 2.1.280 refuses it (400, "version 2.1.290 or newer is required"); 2.1.290
  // to 2.1.319 run it as "unrecognized_model"; 2.1.321 is the first that knows
  // it (there is no 2.1.320). Tested 2026-11-10.
  "claude-fable-5-2": "2.1.321",
  // 2.1.325 to 2.1.353 run both as "unrecognized_model"; 2.1.354 is the first
  // release that knows them. Tested 2026-12-22.
  "claude-opus-5-6": "2.1.354",
  "claude-sonnet-5-6": "2.1.354",
};

/** Minimum Claude Code version for a model, or null when it has none. */
export function requiredClaudeVersion(modelId: string): string | null {
  const base = baseModelId(modelId);
  for (const prefix of Object.keys(MIN_CLAUDE_VERSION)) {
    if (base.startsWith(prefix)) return MIN_CLAUDE_VERSION[prefix];
  }
  return null;
}

/**
 * Compare two dotted versions numerically: negative when a < b, 0 when equal,
 * positive when a > b. Tolerates noise around the numbers, so the raw output of
 * `claude --version` ("2.1.258 (Claude Code)") compares cleanly. Anything after
 * a "-" (pre-release tags) is ignored.
 */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => {
    const m = v.match(/\d+(?:\.\d+)*/);
    return m ? m[0].split(".").map((n) => parseInt(n, 10)) : [];
  };
  const pa = parts(a);
  const pb = parts(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * The version a model needs when the installed Claude is too old for it, else
 * null. An unknown installed version is never treated as too old: nudging
 * someone to update on a guess is worse than letting the chat say so itself.
 */
export function claudeUpdateNeeded(modelId: string, installed?: string): string | null {
  const required = requiredClaudeVersion(modelId);
  if (!required || !installed || !/\d/.test(installed)) return null;
  return compareVersions(installed, required) < 0 ? required : null;
}

/**
 * Pull the versions out of Claude's "too old for this model" error. It can
 * arrive bare or wrapped in another message (e.g. a failed compaction), so this
 * looks for the phrase anywhere in the text. Returns null when it isn't there.
 */
export function parseClaudeUpdateError(text: string): { required: string; current?: string } | null {
  if (!text) return null;
  const req = text.match(/version\s+v?(\d+(?:\.\d+)+)\s+or\s+(?:newer|later|above|higher)\s+is\s+required/i);
  if (!req) return null;
  const cur = text.match(/Claude\s+Code\s+v?(\d+(?:\.\d+)+)\s+does\s+not\s+support/i);
  return { required: req[1], ...(cur ? { current: cur[1] } : {}) };
}

/**
 * Claude's login has expired or been revoked, so the turn ended on an auth
 * error instead of a reply. The wording varies by Claude version and by
 * whether the refresh or the request failed, so this matches the known
 * phrasings anywhere in the text.
 */
const CLAUDE_AUTH_ERROR_RE =
  /failed to authenticate|oauth (session|token) (has )?(expired|been revoked)|authentication_error|invalid bearer token|please run \/login/i;

export function isClaudeAuthError(text: string): boolean {
  return !!text && CLAUDE_AUTH_ERROR_RE.test(text);
}

/**
 * The model to carry a reopened conversation on, from what its transcript
 * recorded. The transcript stores the API model ID, which never carries the
 * "[1m]" suffix, so a conversation that grew past 200K on an older model's
 * long-context variant would come back on the 200K one and have to be
 * squeezed down before the next message. When the last context the
 * transcript recorded is over what the plain ID allows, the suffix goes back.
 */
export function resumeModel(recorded: string | null | undefined, lastContextTokens: number): string | null {
  if (!recorded) return null;
  if (lastContextTokens > getContextLimit(recorded) && !isNative1M(recorded) && !recorded.includes("[1m]")) {
    return `${recorded}[1m]`;
  }
  return recorded;
}

/**
 * The model and the last context size a transcript recorded, from its main
 * thread only: a sub-agent's replies run on their own (often smaller) model.
 * Pure: takes the parsed jsonl lines, for the desktop reader and the phone.
 */
export function transcriptModel(lines: unknown[]): { model: string | null; contextTokens: number } {
  for (let i = lines.length - 1; i >= 0; i--) {
    const d = lines[i];
    if (!isRecord(d) || d.type !== "assistant" || d.isSidechain === true) continue;
    const message = isRecord(d.message) ? d.message : {};
    const id = message.model;
    if (typeof id !== "string" || !id.startsWith("claude-")) continue;
    const u = isRecord(message.usage) ? message.usage : {};
    const contextTokens = tokens(u.input_tokens) + tokens(u.cache_creation_input_tokens) + tokens(u.cache_read_input_tokens);
    return { model: id, contextTokens };
  }
  return { model: null, contextTokens: 0 };
}


/** A usage count from a transcript line; absent (or not a number) counts as none. */
function tokens(v: unknown): number {
  return typeof v === "number" ? v : 0;
}

/** The permission modes a conversation can run in, as both devices name them. */
export const PERMISSION_MODES = [
  {
    id: "manual",
    name: "Ask first",
    desc: "Asks before tools not in your allow list",
  },
  {
    id: "acceptEdits",
    name: "Auto-edit",
    desc: "Also auto-approves file writes and edits",
  },
  {
    id: "bypassPermissions",
    name: "Never ask",
    desc: "All tools run automatically — no prompts",
  },
];
