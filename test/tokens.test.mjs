import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { Pool } from "pg";
import {
  createStore,
  postgresMigrate,
  postgresSchema,
  sqliteSchema,
} from "../lib/db.ts";
import { bearerToken, hashToken, mintToken, tokenPrefix } from "../lib/tokens.ts";

const postgresUrl = process.env.TEST_DATABASE_URL || "";

test("minted tokens use ll_ prefix and hash stably", () => {
  const token = mintToken();
  assert.ok(token.startsWith(tokenPrefix));
  assert.equal(hashToken(token), hashToken(token));
  assert.notEqual(hashToken(token), hashToken(mintToken()));
  assert.equal(bearerToken("Bearer " + token), token);
  assert.equal(bearerToken("bearer " + token), token);
  assert.equal(bearerToken("Bearer nope"), null);
  assert.equal(bearerToken(null), null);
});

async function withStore(label, run) {
  if (label === "sqlite") {
    const local = new DatabaseSync(":memory:");
    local.exec(sqliteSchema);
    // Minimal user row for profile lookup.
    local.exec(`
      CREATE TABLE linklist_user (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL
      );
    `);
    local
      .prepare("INSERT INTO linklist_user VALUES (?,?,?)")
      .run("owner", "Owner", "owner@example.com");
    local
      .prepare("INSERT INTO linklist_user VALUES (?,?,?)")
      .run("other", "Other", "other@example.com");
    const db = createStore(local, null);
    await run(db);
    return;
  }
  const pool = new Pool({ connectionString: postgresUrl });
  await pool.query(`
    DROP TABLE IF EXISTS linklist_api_tokens CASCADE;
    DROP TABLE IF EXISTS linklist_items CASCADE;
    DROP TABLE IF EXISTS linklist_tags CASCADE;
    DROP TABLE IF EXISTS linklist_filters CASCADE;
    DROP TABLE IF EXISTS linklist_user CASCADE;
  `);
  await pool.query(postgresSchema);
  await pool.query(postgresMigrate);
  await pool.query(`
    CREATE TABLE linklist_user (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL
    );
    INSERT INTO linklist_user VALUES
      ('owner','Owner','owner@example.com'),
      ('other','Other','other@example.com');
  `);
  const db = createStore(null, pool);
  try {
    await run(db);
  } finally {
    await pool.end();
  }
}

function defineTokenTests(label, options = {}) {
  test(`api tokens (${label}): create, lookup, revoke`, options, async () => {
    await withStore(label, async (db) => {
      const created = await db.createApiToken("owner", "Scripts");
      assert.ok(created.token.startsWith(tokenPrefix));
      assert.equal(created.name, "Scripts");
      const listed = await db.listApiTokens("owner");
      assert.equal(listed.length, 1);
      assert.equal(listed[0].id, created.id);
      assert.equal(listed[0].lastUsedAt, null);
      assert.equal(await db.touchApiToken(created.token), "owner");
      const used = await db.listApiTokens("owner");
      assert.ok(used[0].lastUsedAt);
      assert.equal(await db.touchApiToken(mintToken()), null);
      assert.equal(await db.revokeApiToken("owner", created.id), true);
      assert.equal(await db.touchApiToken(created.token), null);
      assert.equal(await db.listApiTokens("owner").then((t) => t.length), 0);
    });
  });

  test(
    `api tokens (${label}): cannot touch another owner's data`,
    options,
    async () => {
      await withStore(label, async (db) => {
        const ownerToken = await db.createApiToken("owner", "Owner");
        const otherToken = await db.createApiToken("other", "Other");
        const item = {
          id: "item-1",
          title: "Album",
          author: "Artist",
          description: "",
          image: "",
          score: null,
          tags: ["music"],
          added: Date.now(),
          links: [{ name: "Site", url: "https://example.com" }],
        };
        assert.equal(await db.upsertItem("owner", item), true);
        assert.equal(
          await db.upsertItem("other", { ...item, title: "Stolen" }),
          false,
        );
        assert.equal(await db.touchApiToken(ownerToken.token), "owner");
        assert.equal(await db.touchApiToken(otherToken.token), "other");
        assert.equal(await db.revokeApiToken("other", ownerToken.id), false);
        assert.equal(await db.touchApiToken(ownerToken.token), "owner");
        assert.equal(
          (await db.read("other")).items.length,
          0,
        );
        assert.equal((await db.read("owner")).items[0].title, "Album");
      });
    },
  );
}

defineTokenTests("sqlite");
defineTokenTests("postgres", {
  skip: !postgresUrl && "Set TEST_DATABASE_URL to run Postgres token tests",
});
