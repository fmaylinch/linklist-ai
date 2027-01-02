import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { Pool } from "pg";
import {
  createStore,
  migrateSqlite,
  postgresMigrate,
  postgresSchema,
  sqliteSchema,
} from "../lib/db.ts";

const postgresUrl = process.env.TEST_DATABASE_URL || "";

test("postgres migrate adds position without rewriting other columns", () => {
  assert.match(
    postgresMigrate,
    /ALTER TABLE linklist_tags ADD COLUMN IF NOT EXISTS position integer/,
  );
  assert.match(
    postgresMigrate,
    /ALTER TABLE linklist_filters ADD COLUMN IF NOT EXISTS position integer/,
  );
  assert.match(
    postgresMigrate,
    /ALTER TABLE linklist_filters ADD COLUMN IF NOT EXISTS icon text/,
  );
  assert.match(
    postgresMigrate,
    /ALTER TABLE linklist_filters ADD COLUMN IF NOT EXISTS color text/,
  );
  assert.doesNotMatch(postgresMigrate, /DROP TABLE/);
  assert.match(postgresMigrate, /ALTER TABLE linklist_filters DROP COLUMN token/);
  assert.equal(postgresMigrate.match(/DROP COLUMN/g)?.length, 1);
});

test("sqlite migrate backfills tag and filter order from rowid", () => {
  const local = new DatabaseSync(":memory:");
  local.exec(`
    CREATE TABLE linklist_tags (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      color TEXT,
      icon TEXT,
      UNIQUE (owner_id, name)
    );
    CREATE TABLE linklist_filters (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      query TEXT NOT NULL,
      token TEXT UNIQUE
    );
  `);
  local
    .prepare("INSERT INTO linklist_tags (id,owner_id,name) VALUES (?,?,?)")
    .run("t1", "owner", "music");
  local
    .prepare("INSERT INTO linklist_tags (id,owner_id,name) VALUES (?,?,?)")
    .run("t2", "owner", "film");
  local
    .prepare("INSERT INTO linklist_tags (id,owner_id,name) VALUES (?,?,?)")
    .run("t3", "other", "books");
  local
    .prepare(
      "INSERT INTO linklist_filters (id,owner_id,name,query,token) VALUES (?,?,?,?,?)",
    )
    .run("f1", "owner", "Movie night", ".film", null);
  local
    .prepare(
      "INSERT INTO linklist_filters (id,owner_id,name,query,token) VALUES (?,?,?,?,?)",
    )
    .run("f2", "owner", "Design picks", ".design", null);
  migrateSqlite(local);
  migrateSqlite(local);
  assert.deepEqual(
    local
      .prepare(
        "SELECT name, position FROM linklist_tags WHERE owner_id=? ORDER BY position",
      )
      .all("owner")
      .map((row) => [row.name, row.position]),
    [
      ["music", 0],
      ["film", 1],
    ],
  );
  assert.equal(
    local.prepare("SELECT position FROM linklist_tags WHERE id=?").get("t3")
      .position,
    0,
  );
  assert.deepEqual(
    local
      .prepare(
        "SELECT name, position FROM linklist_filters WHERE owner_id=? ORDER BY position",
      )
      .all("owner")
      .map((row) => [row.name, row.position]),
    [
      ["Movie night", 0],
      ["Design picks", 1],
    ],
  );
  const columns = local
    .prepare("PRAGMA table_info(linklist_filters)")
    .all()
    .map((row) => row.name);
  assert.ok(columns.includes("icon"));
  assert.ok(columns.includes("color"));
  assert.ok(columns.includes("shared"));
  assert.equal(columns.includes("token"), false);
  assert.equal(
    local.prepare("SELECT icon, color FROM linklist_filters WHERE id=?").get("f1")
      .icon,
    null,
  );
});

async function postgresHarness() {
  const pool = new Pool({ connectionString: postgresUrl });
  await pool.query(`
    DROP TABLE IF EXISTS linklist_api_tokens CASCADE;
    DROP TABLE IF EXISTS linklist_items CASCADE;
    DROP TABLE IF EXISTS linklist_tags CASCADE;
    DROP TABLE IF EXISTS linklist_filters CASCADE;
  `);
  return pool;
}

test(
  "postgres migrate backfills current tag and filter order",
  {
    skip:
      !postgresUrl && "Set TEST_DATABASE_URL to run Postgres order migration",
  },
  async () => {
    const pool = await postgresHarness();
    try {
      await pool.query(`
        CREATE TABLE linklist_items (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL,
          title TEXT NOT NULL,
          author TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          image TEXT NOT NULL DEFAULT '',
          date TEXT,
          added BIGINT NOT NULL,
          links JSONB NOT NULL,
          tag_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
          search TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE linklist_tags (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL,
          name TEXT NOT NULL,
          color TEXT,
          icon TEXT,
          UNIQUE (owner_id, name)
        );
        CREATE TABLE linklist_filters (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL,
          name TEXT NOT NULL,
          query TEXT NOT NULL,
          token TEXT UNIQUE
        );
      `);
      await pool.query(
        "INSERT INTO linklist_tags (id,owner_id,name) VALUES ($1,$2,$3),($4,$5,$6),($7,$8,$9)",
        ["t1", "owner", "music", "t2", "owner", "film", "t3", "other", "books"],
      );
      await pool.query(
        "INSERT INTO linklist_filters (id,owner_id,name,query) VALUES ($1,$2,$3,$4),($5,$6,$7,$8)",
        [
          "11111111-1111-4111-8111-111111111111",
          "owner",
          "Movie night",
          ".film",
          "22222222-2222-4222-8222-222222222222",
          "owner",
          "Design picks",
          ".design",
        ],
      );
      await pool.query(postgresMigrate);
      await pool.query(postgresMigrate);
      const tags = (
        await pool.query(
          "SELECT name, position FROM linklist_tags WHERE owner_id=$1 ORDER BY position",
          ["owner"],
        )
      ).rows;
      assert.deepEqual(
        tags.map((row) => row.name),
        ["music", "film"],
      );
      assert.deepEqual(
        tags.map((row) => Number(row.position)),
        [0, 1],
      );
      const filters = (
        await pool.query(
          "SELECT name, position FROM linklist_filters WHERE owner_id=$1 ORDER BY position",
          ["owner"],
        )
      ).rows;
      assert.deepEqual(
        filters.map((row) => row.name),
        ["Movie night", "Design picks"],
      );
      const painted = (
        await pool.query(
          "SELECT icon, color FROM linklist_filters WHERE name=$1",
          ["Movie night"],
        )
      ).rows[0];
      assert.equal(painted.icon, null);
      assert.equal(painted.color, null);
    } finally {
      await pool.end();
    }
  },
);

async function withStore(label, run) {
  if (label === "sqlite") {
    const local = new DatabaseSync(":memory:");
    local.exec(sqliteSchema);
    migrateSqlite(local);
    await run(createStore(local, null));
    return;
  }
  const pool = await postgresHarness();
  try {
    await pool.query(postgresSchema);
    await pool.query(postgresMigrate);
    await run(createStore(null, pool), pool);
  } finally {
    await pool.end();
  }
}

for (const label of ["sqlite", "postgres"]) {
  const options =
    label === "postgres"
      ? {
          skip:
            !postgresUrl && "Set TEST_DATABASE_URL to run Postgres order tests",
        }
      : {};
  test(`store (${label}): reorder tags and filters for the owner only`, options, async () => {
    await withStore(label, async (db) => {
      await db.upsertTag("owner", { name: "music" });
      await db.upsertTag("owner", { name: "film" });
      await db.upsertTag("owner", { name: "books" });
      await db.upsertTag("other", { name: "secret" });
      const movie = "11111111-1111-4111-8111-111111111111";
      const design = "22222222-2222-4222-8222-222222222222";
      const foreign = "33333333-3333-4333-8333-333333333333";
      await db.upsertFilter("owner", {
        id: movie,
        name: "Movie night",
        query: ".film",
        shared: false,
      });
      await db.upsertFilter("owner", {
        id: design,
        name: "Design picks",
        query: ".design",
        shared: false,
      });
      await db.upsertFilter("other", {
        id: foreign,
        name: "Secret",
        query: ".secret",
        shared: false,
      });
      assert.deepEqual(
        (await db.read("owner")).tags.map((tag) => tag.name),
        ["music", "film", "books"],
      );
      assert.deepEqual(
        (await db.read("owner")).filters.map((filter) => filter.name),
        ["Movie night", "Design picks"],
      );
      await db.reorderTags("owner", ["books", "missing", "music"]);
      await db.reorderFilters("owner", [design, foreign, movie]);
      await db.reorderTags("other", ["secret"]);
      const owner = await db.read("owner");
      assert.deepEqual(
        owner.tags.map((tag) => tag.name),
        ["books", "music", "film"],
      );
      assert.deepEqual(
        owner.filters.map((filter) => filter.id),
        [design, movie],
      );
      assert.deepEqual(
        (await db.read("other")).tags.map((tag) => tag.name),
        ["secret"],
      );
      assert.deepEqual(
        (await db.read("other")).filters.map((filter) => filter.id),
        [foreign],
      );
      await db.upsertTag("owner", { name: "vinyl" });
      assert.deepEqual(
        (await db.read("owner")).tags.map((tag) => tag.name),
        ["books", "music", "film", "vinyl"],
      );
    });
  });
}
