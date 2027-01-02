import test from "node:test";
import assert from "node:assert/strict";
import { displayName } from "../lib/display-name.ts";

test("display names are trimmed and must be 1 to 60 characters", () => {
  assert.equal(displayName("  Ferran  "), "Ferran");
  assert.equal(displayName(""), null);
  assert.equal(displayName("   "), null);
  assert.equal(displayName("a".repeat(60)), "a".repeat(60));
  assert.equal(displayName("a".repeat(61)), null);
});
