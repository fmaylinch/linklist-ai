import test from "node:test";
import assert from "node:assert/strict";
import {
  changeTag,
  chipRowMode,
  deleteTag,
  filterSchema,
  librarySchema,
  itemSchema,
  isTagQuery,
  match,
  normalizeSavedQuery,
  orQueryTag,
  parseQuery,
  applyOrder,
  compareItems,
  orderByIds,
  parseTags,
  queryHasTag,
  shuffleItems,
  searchText,
  sortArrow,
  sortItemTags,
  shared,
  toggleQueryTag,
  tagDeleteSchema,
  tagWriteSchema,
  toggleTagText,
  withItem,
} from "../lib/model.ts";
import { sample } from "../lib/demo.ts";
import { extract, publicIP } from "../lib/import.ts";

test("parseTags trims and de-duplicates names case-insensitively", () => {
  assert.deepEqual(parseTags(" film, Animation, film ,ANIMATION "), [
    "film",
    "animation",
  ]);
  assert.deepEqual(parseTags("Music   music,MUSIC"), ["music"]);
  assert.deepEqual(parseTags(""), []);
});

test("toggleTagText adds and removes tags without duplicates", () => {
  assert.equal(toggleTagText("", "Film"), "film");
  assert.equal(toggleTagText("film", "film"), "");
  assert.equal(
    toggleTagText("film, music", "animation"),
    "film, music, animation",
  );
  assert.equal(
    toggleTagText("film, music, animation", "Music"),
    "film, animation",
  );
  assert.equal(toggleTagText("film, film", "film"), "");
});

test("tag API bodies are bare objects (no tag wrapper), with optional old for rename", () => {
  assert.ok(
    tagWriteSchema.safeParse({
      name: "film",
      icon: "Film",
      color: "#ff7b71",
    }).success,
  );
  assert.ok(
    tagWriteSchema.safeParse({
      name: "cinema",
      icon: "Film",
      old: "film",
    }).success,
  );
  assert.equal(
    tagWriteSchema.safeParse({
      tag: { name: "film", icon: "Film" },
    }).success,
    false,
  );
  assert.ok(tagDeleteSchema.safeParse({ name: "film" }).success);
  assert.equal(tagDeleteSchema.safeParse({ tag: "film" }).success, false);
});

test("AND across ordinary fields, exact tag intersection, independent of case and order", () => {
  const lib = sample();
  assert.ok(librarySchema.safeParse(lib).success);
  const find = (q) => lib.items.filter((i) => match(i, q)).map((i) => i.author);
  assert.deepEqual(find("soft cult .music .CD"), ["Softcult"]);
  assert.deepEqual(find(".music .cd rainbows"), []);
  assert.deepEqual(find("soft .mus"), []);
  assert.deepEqual(find("shoegaze"), []);
  assert.deepEqual(find("vinyl"), []);
  assert.deepEqual(find(".vinyl"), ["Radiohead"]);
  assert.doesNotMatch(searchText(lib.items[3]), /\bvinyl\b/);
  assert.deepEqual(find("radio piano"), ["Radiohead"]);
  assert.deepEqual(find("spotify"), []);
  assert.deepEqual(find("2025-10-20"), ["Softcult"]);
  assert.match(searchText(lib.items[0]), /softcult/);
  assert.doesNotMatch(searchText(lib.items[0]), /[A-Z]/);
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
  lib.filters[0].token = null;
  assert.equal(shared(lib, key), null);
});
test("legacy favorite flags disappear and old restricted links never broaden", () => {
  const lib = sample();
  const restricted = crypto.randomUUID(),
    ordinary = crypto.randomUUID();
  lib.items[0].favorite = true;
  Object.assign(lib.filters[0], { favorites: true, token: restricted });
  Object.assign(lib.filters[1], { favorites: false, token: ordinary });
  const next = librarySchema.parse(lib);
  assert.equal(shared(next, restricted), null);
  assert.equal(next.filters[0].query, ".music .cd");
  assert.equal(shared(next, ordinary).library.items.length, 2);
  assert.doesNotMatch(JSON.stringify(next), /"favorites?":/);
  assert.equal(match(lib.items[0], "favorite"), false);
  assert.deepEqual(librarySchema.parse(next), next);
});
test("tag deletion affects only exact terms, preserves items and disables expanded public filters", () => {
  const lib = sample();
  const [mixed, only, unrelated] = lib.filters;
  mixed.query = ".CD  soft .cd .music";
  only.query = ".cd";
  unrelated.query = ".cds cd";
  for (const f of lib.filters) f.token = crypto.randomUUID();
  const { library, ...impact } = deleteTag(lib, "cd");
  assert.deepEqual(impact, { items: 1, filters: 2, removed: 1, links: 2 });
  assert.ok(librarySchema.safeParse(library).success);
  assert.deepEqual(
    library.items.map((i) => i.id),
    lib.items.map((i) => i.id),
  );
  assert.deepEqual(library.items[0].tags, ["music"]);
  assert.equal(
    library.tags.some((t) => t.name === "cd"),
    false,
  );
  assert.deepEqual(library.filters, [
    { ...mixed, query: "soft .music", token: null },
    unrelated,
  ]);
  assert.equal(shared(library, mixed.token), null);
  assert.equal(shared(library, only.token), null);
  assert.ok(shared(library, unrelated.token));
  assert.equal(lib.items[0].tags.includes("cd"), true);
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
    tags: ["music"],
    genres: ["rock", "pop-rock"],
  });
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

test("parseQuery splits OR groups and drops empty pipe segments", () => {
  assert.deepEqual(parseQuery(".film | .tv"), [
    { tags: ["film"], words: [] },
    { tags: ["tv"], words: [] },
  ]);
  assert.deepEqual(parseQuery("beatles .music | beatles .film"), [
    { tags: ["music"], words: ["beatles"] },
    { tags: ["film"], words: ["beatles"] },
  ]);
  assert.deepEqual(parseQuery(".film |"), [{ tags: ["film"], words: [] }]);
  assert.deepEqual(parseQuery("| .tv"), [{ tags: ["tv"], words: [] }]);
  assert.deepEqual(parseQuery("||"), []);
  assert.deepEqual(parseQuery("  |  "), []);
  assert.equal(isTagQuery(".film | .tv"), true);
  assert.equal(isTagQuery(".film | .tv | .music"), true);
  assert.equal(isTagQuery("beatles | .film"), false);
  assert.equal(isTagQuery(".film wildwood"), false);
  assert.equal(isTagQuery("|"), false);
  assert.equal(toggleQueryTag(".film | .tv", "music"), ".film | .tv .music");
  assert.equal(toggleQueryTag(".film | .tv", "tv"), ".film");
});
test("standalone or is the OR operator; or inside words is not", () => {
  assert.deepEqual(parseQuery(".film or .tv"), parseQuery(".film | .tv"));
  assert.deepEqual(parseQuery(".film OR .tv"), parseQuery(".film | .tv"));
  assert.deepEqual(parseQuery(".film Or .tv"), parseQuery(".film | .tv"));
  assert.deepEqual(parseQuery("beatles .music OR beatles .film"), [
    { tags: ["music"], words: ["beatles"] },
    { tags: ["film"], words: ["beatles"] },
  ]);
  assert.deepEqual(parseQuery("Orwell"), [{ tags: [], words: ["orwell"] }]);
  assert.deepEqual(parseQuery("door"), [{ tags: [], words: ["door"] }]);
  assert.deepEqual(parseQuery(".horror"), [{ tags: ["horror"], words: [] }]);
  assert.deepEqual(parseQuery("orwell or door"), [
    { tags: [], words: ["orwell"] },
    { tags: [], words: ["door"] },
  ]);
  assert.equal(isTagQuery(".film or .tv"), true);
  assert.equal(isTagQuery(".film OR .tv"), true);
  assert.equal(isTagQuery("or"), false);
  assert.equal(toggleQueryTag(".film or .tv", "tv"), ".film");
  assert.equal(orQueryTag("", "tv"), ".tv");
  assert.equal(orQueryTag(".film", "tv"), ".film | .tv");
  assert.equal(orQueryTag(".film | .tv", "tv"), ".film");
  assert.equal(orQueryTag(".film or .tv", "tv"), ".film");
  assert.equal(queryHasTag(".film | .animation .music | .tv", "film"), true);
  assert.equal(queryHasTag(".film | .animation .music | .tv", "music"), true);
  assert.equal(queryHasTag(".film | .animation .music | .tv", "tv"), true);
  assert.equal(queryHasTag(".film | .animation .music | .tv", "cd"), false);
});
test("chip row shows saved filters when idle and tags otherwise", () => {
  const filters = [
    { id: "a", query: ".music .cd" },
    { id: "b", query: ".film or .tv" },
  ];
  assert.equal(normalizeSavedQuery("  .Film   OR  .TV "), ".film | .tv");
  assert.deepEqual(
    chipRowMode({ focused: false, query: "", filters }),
    { mode: "filters", activeId: undefined },
  );
  assert.deepEqual(
    chipRowMode({ focused: false, query: ".film | .tv", filters }),
    { mode: "filters", activeId: "b" },
  );
  assert.deepEqual(
    chipRowMode({ focused: true, query: "", filters }),
    { mode: "tags", activeId: undefined },
  );
  assert.deepEqual(
    chipRowMode({ focused: false, query: "soft", filters }),
    { mode: "tags", activeId: undefined },
  );
  assert.deepEqual(
    chipRowMode({ focused: false, query: "", filters: [] }),
    { mode: "tags", activeId: undefined },
  );
  assert.deepEqual(
    chipRowMode({ share: true, focused: false, query: "", filters }),
    { mode: "tags", activeId: undefined },
  );
});
test("saved filters accept optional icon and color", () => {
  const id = "ba5209d1-1b9b-4e88-a28b-2b55baf6c000";
  assert.deepEqual(
    filterSchema.parse({
      id,
      name: "Movie night",
      query: ".film",
      token: null,
      icon: "Film",
      color: "#ff786c",
    }),
    {
      id,
      name: "Movie night",
      query: ".film",
      token: null,
      icon: "Film",
      color: "#ff786c",
    },
  );
  assert.equal(
    filterSchema.safeParse({
      id,
      name: "Movie night",
      query: ".film",
      token: null,
      icon: "not-an-icon",
    }).success,
    false,
  );
});
test("OR groups match any alternative; public shares reject words and empty queries", () => {
  const lib = sample();
  const titles = (q) =>
    lib.items.filter((i) => match(i, q)).map((i) => i.title);
  assert.deepEqual(titles(".film | .tv"), [
    "Dune: Part Two",
    "Perfect Days",
  ]);
  assert.deepEqual(titles(".film or .tv"), titles(".film | .tv"));
  assert.deepEqual(titles("beatles .music OR beatles .film"), []);
  assert.deepEqual(titles(".film | .tv | .music"), [
    "See You in the Dark",
    "Dune: Part Two",
    "In Rainbows",
    "Perfect Days",
  ]);
  assert.deepEqual(titles("beatles .music | beatles .film"), []);
  assert.deepEqual(titles("beatles | .film"), [
    "Dune: Part Two",
    "Perfect Days",
  ]);
  assert.equal(lib.items.filter((i) => match(i, "|")).length, 6);
  const key = crypto.randomUUID();
  lib.filters[0].query = ".film | .music";
  lib.filters[0].token = key;
  assert.equal(shared(lib, key).library.items.length, 4);
  lib.filters[0].query = "soft .music";
  assert.equal(shared(lib, key).library.items.length, 0);
  lib.filters[0].query = "|";
  assert.equal(shared(lib, key).library.items.length, 0);
});
test("recommended names become r: tokens in search text", () => {
  const parsed = itemSchema.parse({
    id: "rec-1",
    title: "Album",
    author: "Artist",
    description: "Studio album",
    image: "",
    tags: ["music"],
    added: 1,
    links: [{ name: "Site", url: "https://example.com/album" }],
  });
  assert.equal(parsed.recommended, "");
  assert.equal(
    itemSchema.safeParse({ ...parsed, recommended: "x".repeat(181) }).success,
    false,
  );
  const item = { ...parsed, recommended: "David Max" };
  assert.match(searchText(item), /\br:david\b/);
  assert.match(searchText(item), /\br:max\b/);
  assert.doesNotMatch(searchText(item), /(^| )david( |$)/);
  assert.equal(match(item, "r:david"), true);
  assert.equal(match(item, "r:max"), true);
  assert.equal(match(item, "david"), false);
  assert.equal(match(item, "r:maxine"), false);
  assert.equal(isTagQuery("r:david"), false);
});
test("search covers title, author, description and dates, not tags, link URLs or labels", () => {
  const lib = sample();
  const dune = lib.items.find((i) => i.title.startsWith("Dune"));
  assert.ok(dune);
  assert.equal(match(dune, "title"), false);
  assert.equal(match(dune, "author"), false);
  assert.equal(match(dune, "description"), false);
  assert.equal(match(dune, "imdb"), false);
  assert.equal(match(dune, "tt15239678"), false);
  assert.ok(match(dune, "dune"));
  assert.ok(match(dune, "villeneuve"));
  assert.equal(match(dune, "sci-fi"), false);
  assert.ok(match(dune, ".sci-fi"));
  assert.ok(match(dune, "2024-03"));
  assert.equal(lib.items.filter((i) => match(i, "title")).length, 0);
  assert.doesNotMatch(searchText(dune), /\btitle\b|imdb|tt15239678|sci-fi/);
  const rainbows = lib.items.find((i) => i.title === "In Rainbows");
  assert.ok(rainbows);
  assert.equal(match(rainbows, "spotify"), false);
  assert.equal(match(rainbows, "apple"), false);
  assert.ok(match(rainbows, "radiohead"));
});
test("applyOrder ignores unknown keys and keeps omitted items last", () => {
  const tags = [{ name: "music" }, { name: "film" }, { name: "books" }];
  assert.deepEqual(
    applyOrder(tags, ["film", "missing", "music", "film"], (tag) => tag.name).map(
      (tag) => tag.name,
    ),
    ["film", "music", "books"],
  );
  assert.deepEqual(sortItemTags(["cd", "music", "film"], tags), [
    "music",
    "film",
    "cd",
  ]);
});
test("item sorts reverse when asked and arrows match the active direction", () => {
  const items = [
    { title: "Beta", date: "2024-01-02", added: 20 },
    { title: "Alpha", added: 30 },
    { title: "Gamma", date: "2023", added: 10 },
  ];
  const titles = (sort, reversed = false) =>
    [...items]
      .sort((a, b) => compareItems(a, b, sort, reversed))
      .map((item) => item.title);
  assert.deepEqual(titles("Recently added"), ["Alpha", "Beta", "Gamma"]);
  assert.deepEqual(titles("Recently added", true), ["Gamma", "Beta", "Alpha"]);
  assert.deepEqual(titles("Title"), ["Alpha", "Beta", "Gamma"]);
  assert.deepEqual(titles("Title", true), ["Gamma", "Beta", "Alpha"]);
  assert.deepEqual(titles("Newest date"), ["Beta", "Gamma", "Alpha"]);
  assert.deepEqual(titles("Newest date", true), ["Alpha", "Gamma", "Beta"]);
  assert.equal(sortArrow("Title", false), "up");
  assert.equal(sortArrow("Title", true), "down");
  assert.equal(sortArrow("Newest date", false), "down");
  assert.equal(sortArrow("Newest date", true), "up");
  assert.equal(sortArrow("Recently added", false), "down");
  assert.equal(sortArrow("Recently added", true), "up");
  assert.equal(sortArrow("Shuffle", false), null);
});

test("shuffleItems is Fisher-Yates and orderByIds keeps that order while filtering", () => {
  const items = ["a", "b", "c", "d"];
  const rolls = [0.9, 0.1, 0.5];
  let i = 0;
  assert.deepEqual(
    shuffleItems(items, () => rolls[i++]),
    ["c", "b", "a", "d"],
  );
  assert.deepEqual(items, ["a", "b", "c", "d"]);
  const shuffled = [
    { id: "2" },
    { id: "4" },
    { id: "1" },
    { id: "3" },
  ];
  assert.deepEqual(
    orderByIds([{ id: "1" }, { id: "3" }, { id: "2" }], shuffled.map((item) => item.id)).map(
      (item) => item.id,
    ),
    ["2", "1", "3"],
  );
});
