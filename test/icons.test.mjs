import test from "node:test";
import assert from "node:assert/strict";
import { icons } from "lucide-react";
import { searchIcons } from "../lib/icon-search.ts";
import { librarySchema, empty, shortcuts } from "../lib/model.ts";

test("the full installed catalog and existing shortcuts are accepted", () => {
  const valid = (icon) =>
    librarySchema.safeParse({ ...empty, tags: [{ name: "tag", icon }] })
      .success;
  assert.deepEqual(searchIcons(""), Object.keys(icons).sort());
  assert.ok([...searchIcons(""), ...shortcuts].every(valid));
  assert.equal(valid("constructor"), false);
  assert.equal(valid("NotAnIcon"), false);
});
test("icon searches rank exact names and support synonyms and separators", () => {
  assert.equal(searchIcons("Shopping-bag")[0], "ShoppingBag");
  assert.equal(searchIcons("Map Pin")[0], "MapPin");
  assert.ok(searchIcons("TRAVEL").includes("Plane"));
  assert.ok(searchIcons("food").includes("Pizza"));
  assert.ok(searchIcons("movie").includes("Film"));
  assert.deepEqual(searchIcons("not-an-icon-xyz"), []);
});
