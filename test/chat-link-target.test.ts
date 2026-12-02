import test from "node:test";
import assert from "node:assert/strict";
import { chatLinkTarget } from "../src/chat-link-target";

test("web and email links open on every device", () => {
  for (const desktop of [true, false]) {
    assert.equal(chatLinkTarget("https://example.com/a?b=1", desktop), "https://example.com/a?b=1");
    assert.equal(chatLinkTarget("http://example.com/", desktop), "http://example.com/");
    assert.equal(chatLinkTarget("mailto:hello@example.com", desktop), "mailto:hello@example.com");
  }
});

test("local HTML pages open on desktop only", () => {
  const page = "file:///Users/me/My%20Page.html";
  assert.equal(chatLinkTarget(page, true), page);
  assert.equal(chatLinkTarget(page, false), null);
});

test("other local files and schemes are refused", () => {
  assert.equal(chatLinkTarget("file:///Applications/Calculator.app", true), null);
  assert.equal(chatLinkTarget("file:///tmp/run.command", true), null);
  assert.equal(chatLinkTarget("javascript:alert(1)", true), null);
  assert.equal(chatLinkTarget("not a url", true), null);
});
