import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  createStore,
  postgresMigrate,
  postgresSchema,
  sqliteSchema,
} from "../lib/db.ts";
import { sample } from "../lib/demo.ts";
import { searchText } from "../lib/model.ts";

function store() {
  const local = new DatabaseSync(":memory:");
  local.exec(sqliteSchema);
  return { local, db: createStore(local, null) };
}

const item = {
  id: "item-1",
  title: "Album",
  author: "Artist",
  description: "Studio album",
  image: "",
  score: 83,
  date: "1999-02-18",
  tags: ["music", "cd"],
  // Past INT32_MAX — the value that failed in production under INTEGER.
  added: 1798706812988,
  links: [
    { name: "Site", url: "https://example.com/album" },
    { name: "Spotify", url: "https://open.spotify.com/album/1" },
  ],
};

test("item added timestamps use BIGINT so millisecond values fit Postgres INTEGER limits", () => {
  assert.match(postgresSchema, /\badded\s+BIGINT\b/);
  assert.match(sqliteSchema, /\badded\s+BIGINT\b/);
  assert.match(
    postgresMigrate,
    /ALTER TABLE linklist_items ALTER COLUMN added TYPE BIGINT/,
  );
  // score stays 0–100; tags and filters have no millisecond columns.
  assert.match(postgresSchema, /\bscore\s+INTEGER\b/);
  assert.doesNotMatch(
    postgresSchema.split("CREATE TABLE IF NOT EXISTS linklist_tags")[1],
    /\badded\b/,
  );
  assert.ok(1798706812988 > 2147483647);
});

test("items keep links and tag ids as JSON arrays on the row", async () => {
  const { local, db } = store();
  assert.equal(await db.upsertItem("owner", item), true);
  const library = await db.read("owner");
  assert.equal(library.items.length, 1);
  assert.deepEqual(library.items[0].links, item.links);
  assert.deepEqual(library.items[0].tags.sort(), ["cd", "music"]);
  assert.deepEqual(
    library.tags.map((t) => t.name).sort(),
    ["cd", "music"],
  );
  const row = local
    .prepare("SELECT links, tag_ids, search FROM linklist_items WHERE id=?")
    .get("item-1");
  assert.deepEqual(JSON.parse(row.links), item.links);
  const tagIds = JSON.parse(row.tag_ids);
  assert.equal(tagIds.length, 2);
  assert.ok(tagIds.every((id) => typeof id === "string" && id.length > 0));
  assert.equal(row.search, searchText(item));
  assert.match(row.search, /album/);
  assert.match(row.search, /example\.com/);
  assert.equal(library.items[0].added, item.added);
  assert.equal(typeof library.items[0].added, "number");
});

test("owner checks block writes to another library", async () => {
  const { db } = store();
  assert.equal(await db.upsertItem("owner", item), true);
  assert.equal(await db.upsertItem("other", { ...item, title: "Stolen" }), false);
  assert.equal(await db.deleteItem("other", item.id), false);
  assert.equal(await db.deleteItem("owner", item.id), true);
  assert.equal((await db.read("owner")).items.length, 0);
});

test("item tag ids must belong to the owner; foreign ids are ignored on read", async () => {
  const { local, db } = store();
  await db.upsertItem("owner", item);
  await db.upsertItem("other", {
    ...item,
    id: "item-2",
    tags: ["film"],
  });
  const foreign = local
    .prepare("SELECT id FROM linklist_tags WHERE owner_id=? AND name=?")
    .get("other", "film").id;
  const owned = JSON.parse(
    local.prepare("SELECT tag_ids FROM linklist_items WHERE id=?").get("item-1")
      .tag_ids,
  );
  // Upserts resolve tag names through the owner's tags only, so a later save
  // cannot retain a foreign id planted on the row.
  local
    .prepare("UPDATE linklist_items SET tag_ids=? WHERE id=?")
    .run(JSON.stringify([foreign, ...owned]), "item-1");
  assert.equal(
    await db.upsertItem("owner", { ...item, tags: ["music"] }),
    true,
  );
  const row = local
    .prepare("SELECT tag_ids FROM linklist_items WHERE id=?")
    .get("item-1");
  assert.equal(JSON.parse(row.tag_ids).includes(foreign), false);
  local
    .prepare("UPDATE linklist_items SET tag_ids=? WHERE id=?")
    .run(JSON.stringify([foreign]), "item-1");
  assert.deepEqual((await db.read("owner")).items[0].tags, []);
});

test("tag rename keeps ids; delete strips ids from items in one transaction", async () => {
  const { local, db } = store();
  await db.upsertItem("owner", item);
  const before = local
    .prepare("SELECT tag_ids FROM linklist_items WHERE id=?")
    .get("item-1");
  const musicId = JSON.parse(before.tag_ids).find((id) => {
    const row = local.prepare("SELECT name FROM linklist_tags WHERE id=?").get(id);
    return row.name === "music";
  });
  const filterId = crypto.randomUUID();
  const token = crypto.randomUUID();
  await db.upsertFilter("owner", {
    id: filterId,
    name: "CDs",
    query: ".music .cd",
    token,
  });
  assert.equal(
    await db.upsertTag("owner", { name: "disc", icon: "Disc" }, "cd"),
    true,
  );
  let library = await db.read("owner");
  assert.equal(library.filters[0].query, ".music .disc");
  assert.deepEqual(library.items[0].tags.sort(), ["disc", "music"]);
  // Rename does not rewrite item tag_ids for the unchanged tag.
  const afterRename = JSON.parse(
    local.prepare("SELECT tag_ids FROM linklist_items WHERE id=?").get("item-1")
      .tag_ids,
  );
  assert.ok(afterRename.includes(musicId));
  assert.ok(await db.findPublic(token));
  assert.equal(await db.removeTag("owner", "music"), true);
  library = await db.read("owner");
  assert.deepEqual(library.items[0].tags, ["disc"]);
  assert.equal(library.filters[0].query, ".disc");
  assert.equal(library.filters[0].token, null);
  assert.equal(await db.findPublic(token), null);
  const afterDelete = JSON.parse(
    local.prepare("SELECT tag_ids FROM linklist_items WHERE id=?").get("item-1")
      .tag_ids,
  );
  assert.equal(afterDelete.includes(musicId), false);
  assert.equal(
    local.prepare("SELECT id FROM linklist_tags WHERE id=?").get(musicId),
    undefined,
  );
});

test("public shares resolve by unique token", async () => {
  const { db } = store();
  const demo = sample();
  for (const entry of demo.items) await db.upsertItem("owner", entry);
  for (const tag of demo.tags) await db.upsertTag("owner", tag, tag.name);
  const token = crypto.randomUUID();
  await db.upsertFilter("owner", { ...demo.filters[0], token });
  const shared = await db.findPublic(token);
  assert.equal(shared.name, demo.filters[0].name);
  assert.ok(shared.library.items.length >= 1);
  assert.deepEqual(shared.library.filters, []);
  assert.doesNotMatch(JSON.stringify(shared.library), /Radiohead|film/);
});
