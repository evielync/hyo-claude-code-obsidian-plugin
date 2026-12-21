// A title save still on its way when the phone's connection closes must not
// open a new one. It used to: the save's failure was swallowed, History
// refreshed as if it had landed, and the refresh built a fresh client that
// kept reconnecting to the closed address forever.
import test from "node:test";
import assert from "node:assert/strict";
import { WebSocketServer } from "ws";
import { GatewayClient } from "../src/mobile/gateway-client";
import { saveCustomTitle, listPastSessions } from "../src/mobile/session-parser";

test("a title save cut off by a closed connection doesn't open a new one", async () => {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await new Promise<void>((r) => server.once("listening", () => r()));
  const url = `ws://127.0.0.1:${(server.address() as any).port}`;
  const client = GatewayClient.get(url);
  await new Promise((r) => setTimeout(r, 100));

  // The server never answers the rename, so it is still waiting when the
  // connection closes.
  const refreshed = saveCustomTitle(url, "sid-1", "A title").then(() => listPastSessions(url));
  client.destroy();
  for (const c of server.clients) c.terminate();
  server.close();

  await assert.rejects(refreshed, /Gateway connection closed/);
  assert.equal((GatewayClient as any).instance, client, "no new client was made");
});
