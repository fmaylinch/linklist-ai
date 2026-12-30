import test from "node:test";
import assert from "node:assert/strict";
import {
  changeTag,
  librarySchema,
  match,
  shared,
  withItem,
} from "../lib/model.ts";
import { sample } from "../lib/demo.ts";
import { scoreOf, extract, publicIP } from "../lib/import.ts";

test("AND across ordinary fields, exact tag intersection, independent of case and order", () => {
  const lib = sample();
  assert.ok(librarySchema.safeParse(lib).success);
  const find = (q) => lib.items.filter((i) => match(i, q)).map((i) => i.author);
  assert.deepEqual(find("soft cult .music .CD"), ["Softcult"]);
  assert.deepEqual(find(".music .cd rainbows"), []);
  assert.deepEqual(find("soft .mus"), []);
  assert.deepEqual(find("shoegaze"), []);
  assert.deepEqual(find("vinyl"), []);
  assert.deepEqual(find("radio piano spotify 95"), ["Radiohead"]);
  assert.deepEqual(find("2025-10-20"), ["Softcult"]);
});
test("tag changes propagate to cards and saved queries without modifying other tags", () => {
  const lib = changeTag(
    sample(),
    { name: "disc", icon: "Disc", color: "#aaaaaa" },
    "cd",
  );
  assert.deepEqual(lib.items[0].tags, ["music", "disc"]);
  assert.equal(lib.filters[0].query, ".music .disc");
  assert.equal(lib.tags.find((t) => t.name === "disc").icon, "Disc");
  const updated = withItem(lib, { ...lib.items[0], tags: ["cd", "disc"] });
  assert.equal(updated.items.length, 6);
  assert.deepEqual(updated.tags.at(-1), { name: "cd" });
});
test("public projections return only matches and their tags. Removing the token revokes access", () => {
  const lib = sample(),
    key = crypto.randomUUID();
  assert.equal(shared(lib, key), null);
  lib.filters[0].token = key;
  const result = shared(lib, key).library;
  assert.equal(result.items.length, 1);
  assert.deepEqual(
    result.tags.map((t) => t.name),
    ["music", "cd"],
  );
  assert.deepEqual(result.filters, []);
  assert.doesNotMatch(JSON.stringify(result), /Radiohead|film/);
  lib.filters[0].favorites = true;
  assert.equal(shared(lib, key).library.items.length, 0);
  lib.filters[0].token = null;
  assert.equal(shared(lib, key), null);
});
test("score normalization excludes invalid or absent values", () => {
  for (const [input, max, score] of [
    ["4.5", 5, 90],
    ["7/10", undefined, 70],
    ["87%", undefined, 87],
    [0, 10, 0],
    [12, 10, null],
    [undefined, 5, null],
  ])
    assert.equal(scoreOf(input, max), score);
  assert.equal(scoreOf(3, 5, 1), 50);
});
test("metadata combines Open Graph, JSON-LD and conventional meta tags", () => {
  const data = extract(
    `<meta property="og:image" content="../cover.jpg"><meta name="keywords" content="rock, pop rock"><title>Fallback</title><meta property="og:title" content="My album"><script type="application/ld+json">{"@graph":[{"@type":"MusicAlbum","byArtist":{"name":"Maya"},"aggregateRating":{"ratingValue":8,"bestRating":10},"description":"Live recording"}]}</script>`,
    "https://example.org/a/b",
  );
  assert.deepEqual(data, {
    image: "https://example.org/cover.jpg",
    title: "My album",
    description: "Live recording",
    author: "Maya",
    score: 80,
    tags: ["music", "rock", "pop-rock"],
  });
  assert.equal(
    extract("<title>Page</title>", "https://example.org").score,
    null,
  );
});
test("non-public destinations and unsafe link schemes are excluded", () => {
  for (const ip of [
    "127.0.0.1",
    "::1",
    "10.0.1.1",
    "::ffff:192.168.1.1",
    "169.254.169.254",
    "fe80::2",
    "fc00::1",
    "0.0.0.0",
  ])
    assert.equal(publicIP(ip), false);
  assert.ok(publicIP("1.1.1.1"));
  const lib = sample();
  lib.items[0].links[0].url = "javascript:alert(1)";
  assert.equal(librarySchema.safeParse(lib).success, false);
});
