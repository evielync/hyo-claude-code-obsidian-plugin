import { test } from "node:test";
import assert from "node:assert/strict";
import { MODEL_OPTIONS, claudeUpdateNeeded, getContextLimit, isNative1M } from "../src/models";

test("Opus 5.6 and Sonnet 5.6 are in the picker, with their 1M windows", () => {
  for (const [id, name] of [["claude-opus-5-6", "Opus 5.6"], ["claude-sonnet-5-6", "Sonnet 5.6"]]) {
    const m = MODEL_OPTIONS.find((o) => o.id === id);
    assert.ok(m, id);
    assert.equal(m!.name, name);
    assert.equal(m!.context, "1M");
    assert.equal(isNative1M(id), true);
    assert.equal(getContextLimit(id), 1_000_000);
  }
  assert.equal(MODEL_OPTIONS.some((m) => m.id === "claude-opus-5-5"), false);
  assert.equal(MODEL_OPTIONS.some((m) => m.id === "claude-sonnet-5-5"), false);
});

test("Opus 5.6 and Sonnet 5.6 ask for Claude Code 2.1.354 or newer", () => {
  for (const id of ["claude-opus-5-6", "claude-sonnet-5-6"]) {
    assert.equal(claudeUpdateNeeded(id, "2.1.325 (Claude Code)"), "2.1.354");
    assert.equal(claudeUpdateNeeded(id, "2.1.353"), "2.1.354");
    assert.equal(claudeUpdateNeeded(id, "2.1.354"), null);
  }
  assert.equal(claudeUpdateNeeded("claude-opus-5-5", "2.1.325"), null);
});
