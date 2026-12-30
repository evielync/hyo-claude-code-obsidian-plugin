// A question (AskUserQuestion) gets its answer back to Claude, desktop and
// phone, even while a sub-agent keeps working and its messages arrive with
// the question still open. The stand-in CLI (test/fixtures/fake-claude.mjs)
// asks on "question", streams sub-agent messages on "agentnoise", and only
// carries on once the answer arrives under the request's own id.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const home = mkdtempSync(join(tmpdir(), "hyo-question-home-"));
process.env.HOME = home;
process.env.USERPROFILE = home;
process.env.HYO_MOBILE_SETTINGS = join(home, ".hyo", "mobile-settings.json");
const store = new Map<string, string>();
(globalThis as any).window = {
  localStorage: {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  },
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  addEventListener: () => {},
  removeEventListener: () => {},
};

import { WebSocketServer } from "ws";
import { mountHook } from "./stubs/mini-react";
import { useSessionManager as useDesk } from "../src/hooks/useSessionManager";
import { useSessionManager as usePhone } from "../src/mobile/hooks/useSessionManager";
import { attachGatewaySocket } from "../src/gateway-host";
import { ClaudeTransport } from "../src/claude-transport";
import { setSessionOwnerFactory, shutdownSessionOwners, gatewaySessionReset } from "../src/session-owner";
import { OpenConversationsStore, setOpenConversationsFactory, type OpenEntry } from "../src/open-conversations";
import { getProjectDir, hasTranscript, transcriptLineCount } from "../src/session-parser";
import { GatewayClient } from "../src/mobile/gateway-client";

const fake = join(process.cwd(), "test", "fixtures", "fake-claude.mjs");
chmodSync(fake, 0o755);

async function waitFor(what: string, pred: () => boolean, ms = 10000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (pred()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  assert.fail(`timed out waiting for: ${what}`);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const said = (tab: any) => (tab?.messages || []).filter((m: any) => m.role === "assistant").map((m: any) => m.content).join("\n");
const question = (tab: any) => (tab?.messages || []).map((m: any) => m.askQuestion).find(Boolean);

test("desktop and phone: an answered question reaches Claude while a sub-agent is talking", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "hyo-question-cwd-"));
  process.env.FAKE_PROJECT_DIR = getProjectDir(cwd);
  setSessionOwnerFactory({
    make: (spec, on) => new ClaudeTransport({ ...spec, sessionId: spec.sessionId || undefined, resume: !!spec.sessionId && hasTranscript(spec.cwd, spec.sessionId), ...on }),
    transcriptLines: (c, sid) => transcriptLineCount(c, sid),
    graceMs: 300,
  });
  let saved: OpenEntry[] | null = [];
  setOpenConversationsFactory(() => new OpenConversationsStore({ load: () => saved, save: (e) => (saved = e), seed: () => [] }));
  const config: any = { vault: cwd, cwd, getCwd: () => cwd, cliPath: fake, defaultAgent: "", defaultModel: "claude-opus-5-5", getLiveVoice: () => ({}), onConnectUrl: () => {}, onStatus: () => {}, updateClaude: async () => ({ ok: false }) };
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await new Promise<void>((r) => server.once("listening", () => r()));
  server.on("connection", (ws) => attachGatewaySocket(ws as any, { config: () => config, env: () => process.env }));
  const url = `ws://127.0.0.1:${(server.address() as any).port}`;

  const desk = mountHook(useDesk as any, { cliPath: fake, cwd, model: "claude-opus-5-5", effort: "medium", permissionMode: "default", defaultAgent: "", autoGenerateTitles: false, mainChat: false }) as any;
  const phone = mountHook(usePhone as any, { gatewayUrl: url, model: "claude-opus-5-5", agent: "", askFirst: true, mainChat: false, autoGenerateTitles: false }) as any;
  t.after(() => {
    desk.unmount();
    phone.unmount();
    GatewayClient.get(url).destroy();
    gatewaySessionReset();
    shutdownSessionOwners();
    setSessionOwnerFactory(null);
    setOpenConversationsFactory(null);
    server.close();
  });
  const D = () => desk.result();
  const P = () => phone.result();
  await waitFor("the phone connects", () => GatewayClient.get(url).getStatus() === "connected");

  const answerWhileAgentTalks = async (H: () => any, flush: () => Promise<void>, label: string) => {
    const tab = () => H().tabs.find((x: any) => x.id === H().activeTabId);
    H().sendMessage("question agentnoise");
    await waitFor(`${label}: the question shows`, () => !!question(tab()));
    // The sub-agent's messages keep arriving with the question open.
    await sleep(150);
    await flush();
    const q = question(tab());
    assert.ok(q, `${label}: the question is still up`);
    H().sendQuestionAnswer(q.id, { "Which body?": "Two" });
    await waitFor(`${label}: Claude gets the answer`, () => said(tab()).includes("You picked Two"));
    await waitFor(`${label}: the turn finishes`, () => said(tab()).includes("Echo: question agentnoise"));
    await sleep(200);
    await flush();
    assert.equal(question(tab()), undefined, `${label}: the question box stays closed`);
  };

  await answerWhileAgentTalks(D, () => desk.flush(), "desktop");
  P().newTab();
  await phone.flush();
  await answerWhileAgentTalks(P, () => phone.flush(), "phone");
});
