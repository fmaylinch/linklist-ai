import assert from "node:assert/strict";
import test from "node:test";
import config from "../neon.ts";

test("only new, non-default Neon branches get a seven-day lifetime", () => {
  assert.deepEqual(config.branch({ isDefault: true, exists: true }), {});
  assert.deepEqual(config.branch({ isDefault: false, exists: true }), {});
  assert.deepEqual(config.branch({ isDefault: false, exists: false }), {
    ttl: "7d",
  });
});
