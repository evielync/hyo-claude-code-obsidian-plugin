import test from "node:test";
import assert from "node:assert/strict";
import { liftFor } from "../src/mobile/keyboard-avoidance";

// Sizes from the layout reports on a folding iPhone, 29 Dec to 1 Jan.
test("no lift when Obsidian has already shrunk the panel", () => {
  assert.equal(liftFor(287, 669, 282), 0);
  assert.equal(liftFor(379, 669, 282), 0);
});

test("lifts a box the keyboard covers, by what is covered", () => {
  assert.equal(liftFor(666, 678, 298), 294);
});

test("a hardware keyboard never lifts the box", () => {
  assert.equal(liftFor(666, 678, 0), 0);
  assert.equal(liftFor(666, 678, 69), 0);
});
