import test from "node:test";
import assert from "node:assert/strict";
import {
  VIEW_KEY,
  parseColumnView,
  readColumnView,
  writeColumnView,
} from "../lib/view.ts";

test("column view falls back to grid when nothing is stored or the value is invalid", () => {
  assert.equal(parseColumnView(null), "grid");
  assert.equal(parseColumnView(undefined), "grid");
  assert.equal(parseColumnView(""), "grid");
  assert.equal(parseColumnView("columns"), "grid");
  assert.equal(parseColumnView("LIST"), "grid");
  assert.equal(parseColumnView("list"), "list");
  assert.equal(parseColumnView("grid"), "grid");
});

test("column view reads and writes the device preference", () => {
  const data = new Map();
  const storage = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, value),
  };
  assert.equal(readColumnView(storage), "grid");
  writeColumnView("list", storage);
  assert.equal(data.get(VIEW_KEY), "list");
  assert.equal(readColumnView(storage), "list");
  data.set(VIEW_KEY, "nope");
  assert.equal(readColumnView(storage), "grid");
  assert.equal(
    readColumnView({
      getItem() {
        throw new Error("blocked");
      },
    }),
    "grid",
  );
});
