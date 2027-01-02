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
import { sample } from "../lib/demo.ts";
import { searchText } from "../lib/model.ts";

const postgresUrl = process.env.TEST_DATABASE_URL || "";

const item = {
  id: "item-1",
  title: "Album",
  author: "Artist",
  description: "Studio album",
  image: "",
  date: "1999-02-18",
  recommended: "David Max",
  tags: ["music", "cd"],
  // Past INT32_MAX — the value that failed in production under INTEGER.
  added: 1798706812988,
  links: [
    { name: "Site", url: "https://example.com/album" },
    { name: "Spotify", url: "https://open.spotify.com/album/1" },
  ],
};

test("sqlite migrate adds recommended without rewriting existing items", () => {
  const local = new DatabaseSync(":memory:");
  local.exec(`
    CREATE TABLE linklist_items (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      image TEXT NOT NULL DEFAULT '',
      date TEXT,
      added BIGINT NOT NULL,
      links TEXT NOT NULL,
      tag_ids TEXT NOT NULL DEFAULT '[]',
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
  local
    .prepare(
      "INSERT INTO linklist_items (id,owner_id,title,author,description,image,date,added,links,tag_ids,search) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    )
    .run(
      "item-1",
      "owner",
      "Album",
      "Artist",
      "Studio album",
      "",
      "1999-02-18",
      1798706812988,
      "[]",
      "[]",
      "album",
    );
  local
    .prepare(
      "INSERT INTO linklist_filters (id,owner_id,name,query,token) VALUES (?,?,?,?,?)",
    )
    .run(
      "filter-1",
      "owner",
      "Albums",
      ".music",
      "22222222-2222-4222-8222-222222222222",
    );
  migrateSqlite(local);
  migrateSqlite(local);
  const row = local
    .prepare("SELECT title, recommended FROM linklist_items WHERE id=?")
    .get("item-1");
  assert.equal(row.title, "Album");
  assert.equal(row.recommended, "");
  const columns = local
    .prepare("PRAGMA table_info(linklist_filters)")
    .all()
    .map((entry) => entry.name);
  assert.equal(columns.includes("token"), false);
  assert.equal(columns.includes("shared"), true);
  const filter = local
    .prepare("SELECT name, query, shared FROM linklist_filters WHERE id=?")
    .get("filter-1");
  assert.equal(filter.name, "Albums");
  assert.equal(filter.query, ".music");
  assert.equal(filter.shared, 1);
});

test("rebuildSearch drops tag names from the search column and keeps item data", async () => {
  const h = sqliteHarness();
  try {
    assert.equal(await h.db.upsertItem("owner", item), true);
    h.local
      .prepare("UPDATE linklist_items SET search=? WHERE id=?")
      .run("album artist studio album music cd 1999-02-18", item.id);
    await h.db.rebuildSearch();
    const row = h.local
      .prepare(
        "SELECT title,author,description,date,search,tag_ids FROM linklist_items WHERE id=?",
      )
      .get(item.id);
    assert.equal(row.title, item.title);
    assert.equal(row.author, item.author);
    assert.equal(row.description, item.description);
    assert.equal(row.date, item.date);
    assert.deepEqual(JSON.parse(row.tag_ids).length, 2);
    assert.equal(row.search, searchText(item));
    assert.match(row.search, /\br:david\b/);
    assert.match(row.search, /\br:max\b/);
    assert.doesNotMatch(row.search, /\bmusic\b|\bcd\b/);
    await h.db.rebuildSearch();
    assert.equal(
      h.local.prepare("SELECT search FROM linklist_items WHERE id=?").get(item.id)
        .search,
      row.search,
    );
  } finally {
    await h.close();
  }
});

test("item added timestamps use BIGINT so millisecond values fit Postgres INTEGER limits", () => {
  assert.match(postgresSchema, /\badded\s+BIGINT\b/);
  assert.match(sqliteSchema, /\badded\s+BIGINT\b/);
  assert.match(
    postgresMigrate,
    /ALTER TABLE linklist_items ALTER COLUMN added TYPE BIGINT/,
  );
  assert.match(postgresSchema, /\brecommended\s+TEXT NOT NULL DEFAULT ''/);
  assert.match(sqliteSchema, /\brecommended\s+TEXT NOT NULL DEFAULT ''/);
  assert.match(
    postgresMigrate,
    /ALTER TABLE linklist_items ADD COLUMN IF NOT EXISTS recommended TEXT NOT NULL DEFAULT ''/,
  );
  assert.doesNotMatch(
    postgresSchema.split("CREATE TABLE IF NOT EXISTS linklist_tags")[1],
    /\badded\b/,
  );
  assert.doesNotMatch(postgresSchema, /\bscore\b/);
  assert.doesNotMatch(sqliteSchema, /\bscore\b/);
  assert.ok(1798706812988 > 2147483647);
});

test(
  "node-pg must not bind JS arrays to jsonb (reproduces production 22P02)",
  { skip: !postgresUrl && "Set TEST_DATABASE_URL to run Postgres bind checks" },
  async () => {
    const pool = new Pool({ connectionString: postgresUrl });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("CREATE TEMP TABLE linklist_json_bind (links jsonb)");
      const links = [
        { name: "IMDb", url: "https://www.imdb.com/title/tt2056785/" },
      ];
      await assert.rejects(
        () =>
          client.query("INSERT INTO linklist_json_bind VALUES ($1)", [links]),
        /invalid input syntax for type json/,
      );
      await client.query("ROLLBACK");
      await client.query("BEGIN");
      await client.query("CREATE TEMP TABLE linklist_json_bind (links jsonb)");
      await client.query("INSERT INTO linklist_json_bind VALUES ($1)", [
        JSON.stringify(links),
      ]);
      const row = (await client.query("SELECT links FROM linklist_json_bind"))
        .rows[0];
      assert.deepEqual(row.links, links);
      await client.query("COMMIT");
    } finally {
      client.release();
      await pool.end();
    }
  },
);

function sqliteHarness() {
  const local = new DatabaseSync(":memory:");
  local.exec(sqliteSchema);
  migrateSqlite(local);
  return {
    local,
    db: createStore(local, null),
    async tagId(owner, name) {
      return local
        .prepare("SELECT id FROM linklist_tags WHERE owner_id=? AND name=?")
        .get(owner, name).id;
    },
    async itemTagIds(id) {
      return JSON.parse(
        local.prepare("SELECT tag_ids FROM linklist_items WHERE id=?").get(id)
          .tag_ids,
      );
    },
    async setItemTagIds(id, ids) {
      local
        .prepare("UPDATE linklist_items SET tag_ids=? WHERE id=?")
        .run(JSON.stringify(ids), id);
    },
    async rawLinks(id) {
      return JSON.parse(
        local.prepare("SELECT links FROM linklist_items WHERE id=?").get(id)
          .links,
      );
    },
    async close() {},
  };
}

async function postgresHarness() {
  const pool = new Pool({ connectionString: postgresUrl });
  await pool.query(`
    DROP TABLE IF EXISTS linklist_item_tags CASCADE;
    DROP TABLE IF EXISTS linklist_item_links CASCADE;
    DROP TABLE IF EXISTS linklist_api_tokens CASCADE;
    DROP TABLE IF EXISTS linklist_items CASCADE;
    DROP TABLE IF EXISTS linklist_tags CASCADE;
    DROP TABLE IF EXISTS linklist_filters CASCADE;
  `);
  await pool.query(postgresSchema);
  await pool.query(postgresMigrate);
  return {
    db: createStore(null, pool),
    async tagId(owner, name) {
      return (
        await pool.query(
          "SELECT id FROM linklist_tags WHERE owner_id=$1 AND name=$2",
          [owner, name],
        )
      ).rows[0].id;
    },
    async itemTagIds(id) {
      return (
        await pool.query("SELECT tag_ids FROM linklist_items WHERE id=$1", [id])
      ).rows[0].tag_ids;
    },
    async setItemTagIds(id, ids) {
      await pool.query("UPDATE linklist_items SET tag_ids=$1 WHERE id=$2", [
        ids,
        id,
      ]);
    },
    async rawLinks(id) {
      return (
        await pool.query("SELECT links FROM linklist_items WHERE id=$1", [id])
      ).rows[0].links;
    },
    async close() {
      await pool.end();
    },
  };
}

function defineStoreTests(label, createHarness, options = {}) {
  test(`store (${label}): items keep links and tags`, options, async () => {
    const h = await createHarness();
    try {
      assert.equal(await h.db.upsertItem("owner", item), true);
      const library = await h.db.read("owner");
      assert.equal(library.items.length, 1);
      assert.deepEqual(library.items[0].links, item.links);
      assert.deepEqual(library.items[0].tags.sort(), ["cd", "music"]);
      assert.deepEqual(library.tags.map((t) => t.name).sort(), ["cd", "music"]);
      assert.deepEqual(await h.rawLinks("item-1"), item.links);
      assert.equal(library.items[0].added, item.added);
      assert.equal(typeof library.items[0].added, "number");
      assert.equal(library.items[0].recommended, "David Max");
      assert.match(searchText(item), /album/);
      assert.doesNotMatch(searchText(item), /spotify|example\.com|\bmusic\b|\bcd\b/);
    } finally {
      await h.close();
    }
  });

  test(
    `store (${label}): owner checks block foreign writes`,
    options,
    async () => {
      const h = await createHarness();
      try {
        assert.equal(await h.db.upsertItem("owner", item), true);
        assert.equal(
          await h.db.upsertItem("other", { ...item, title: "Stolen" }),
          false,
        );
        assert.equal(await h.db.deleteItem("other", item.id), false);
        assert.equal(await h.db.deleteItem("owner", item.id), true);
        assert.equal((await h.db.read("owner")).items.length, 0);
      } finally {
        await h.close();
      }
    },
  );

  test(
    `store (${label}): foreign tag ids are ignored on read`,
    options,
    async () => {
      const h = await createHarness();
      try {
        await h.db.upsertItem("owner", item);
        await h.db.upsertItem("other", {
          ...item,
          id: "item-2",
          tags: ["film"],
        });
        const foreign = await h.tagId("other", "film");
        const owned = await h.itemTagIds("item-1");
        await h.setItemTagIds("item-1", [foreign, ...owned]);
        assert.equal(
          await h.db.upsertItem("owner", { ...item, tags: ["music"] }),
          true,
        );
        assert.equal((await h.itemTagIds("item-1")).includes(foreign), false);
        await h.setItemTagIds("item-1", [foreign]);
        assert.deepEqual((await h.db.read("owner")).items[0].tags, []);
      } finally {
        await h.close();
      }
    },
  );

  test(
    `store (${label}): tag rename/delete and public shares`,
    options,
    async () => {
      const h = await createHarness();
      try {
        await h.db.upsertItem("owner", item);
        assert.deepEqual((await h.db.ownerTagNames("owner")).sort(), [
          "cd",
          "music",
        ]);
        const musicId = await h.tagId("owner", "music");
        const saved = await h.db.upsertFilter("owner", {
          id: crypto.randomUUID(),
          name: "CDs",
          query: ".music .cd",
          shared: true,
        });
        assert.equal(
          await h.db.upsertTag("owner", { name: "disc", icon: "Disc" }, "cd"),
          true,
        );
        let library = await h.db.read("owner");
        assert.equal(library.filters[0].query, ".music .disc");
        assert.deepEqual(library.items[0].tags.sort(), ["disc", "music"]);
        assert.ok((await h.itemTagIds("item-1")).includes(musicId));
        assert.ok(await h.db.findPublic("owner", saved.slug));
        assert.equal(await h.db.removeTag("owner", "music"), true);
        library = await h.db.read("owner");
        assert.deepEqual(library.items[0].tags, ["disc"]);
        assert.equal(library.filters[0].query, ".disc");
        assert.equal(library.filters[0].shared, false);
        assert.equal(await h.db.findPublic("owner", saved.slug), null);
        assert.equal((await h.itemTagIds("item-1")).includes(musicId), false);
      } finally {
        await h.close();
      }
    },
  );

  test(`store (${label}): public OR shares return exact tag matches only`, options, async () => {
    const h = await createHarness();
    try {
      const demo = sample();
      for (const entry of demo.items) await h.db.upsertItem("owner", entry);
      for (const tag of demo.tags) await h.db.upsertTag("owner", tag, tag.name);
      const id = crypto.randomUUID();
      const saved = await h.db.upsertFilter("owner", {
        id,
        name: "Screens",
        query: ".film | .tv",
        shared: true,
      });
      let shared = await h.db.findPublic("owner", saved.slug);
      assert.deepEqual(
        shared.library.items.map((item) => item.title).sort(),
        ["Dune: Part Two", "Perfect Days"],
      );
      await h.db.upsertFilter("owner", {
        id,
        name: "Screens",
        query: ".film or .tv",
        shared: true,
      });
      shared = await h.db.findPublic("owner", saved.slug);
      assert.deepEqual(
        shared.library.items.map((item) => item.title).sort(),
        ["Dune: Part Two", "Perfect Days"],
      );
      assert.doesNotMatch(JSON.stringify(shared.library), /Radiohead|Softcult/);
      await h.db.upsertFilter("owner", {
        id,
        name: "Words",
        query: "dune | .tv",
        shared: true,
      });
      shared = await h.db.findPublic("owner", saved.slug);
      assert.equal(shared.library.items.length, 0);
      await h.db.upsertFilter("owner", {
        id,
        name: "Pipes",
        query: "|",
        shared: true,
      });
      shared = await h.db.findPublic("owner", saved.slug);
      assert.equal(shared.library.items.length, 0);
      await h.db.upsertFilter("owner", {
        id,
        name: "Empty",
        query: "   ",
        shared: true,
      });
      shared = await h.db.findPublic("owner", saved.slug);
      assert.equal(shared.library.items.length, 0);
    } finally {
      await h.close();
    }
  });

  test(`store (${label}): sample public projection`, options, async () => {
    const h = await createHarness();
    try {
      const demo = sample();
      for (const entry of demo.items) await h.db.upsertItem("owner", entry);
      for (const tag of demo.tags) await h.db.upsertTag("owner", tag, tag.name);
      const saved = await h.db.upsertFilter("owner", {
        ...demo.filters[0],
        shared: true,
      });
      const shared = await h.db.findPublic("owner", saved.slug);
      assert.equal(shared.name, demo.filters[0].name);
      assert.ok(shared.library.items.length >= 1);
      assert.deepEqual(shared.library.filters, []);
      assert.doesNotMatch(JSON.stringify(shared.library), /Radiohead|film/);
    } finally {
      await h.close();
    }
  });

  test(`store (${label}): saved filters keep icon and color`, options, async () => {
    const h = await createHarness();
    try {
      const id = crypto.randomUUID();
      assert.equal(
        (
          await h.db.upsertFilter("owner", {
            id,
            name: "Movie night",
            query: ".film",
            shared: false,
            icon: "Film",
            color: "#ff786c",
          })
        )?.id,
        id,
      );
      let library = await h.db.read("owner");
      assert.deepEqual(library.filters[0], {
        id,
        name: "Movie night",
        query: ".film",
        shared: false,
        icon: "Film",
        color: "#ff786c",
      });
      assert.equal(
        (
          await h.db.upsertFilter("owner", {
            id,
            name: "Movie night",
            query: ".film",
            shared: false,
          })
        )?.id,
        id,
      );
      library = await h.db.read("owner");
      assert.equal(library.filters[0].icon, undefined);
      assert.equal(library.filters[0].color, undefined);
    } finally {
      await h.close();
    }
  });
}

defineStoreTests("sqlite", async () => sqliteHarness());
defineStoreTests("postgres", postgresHarness, {
  skip: !postgresUrl && "Set TEST_DATABASE_URL to run Postgres store tests",
});

test(
  "postgres end-to-end: tag, item, edit, delete tag, share, delete item",
  {
    skip:
      !postgresUrl && "Set TEST_DATABASE_URL to run Postgres end-to-end flow",
  },
  async () => {
    const h = await postgresHarness();
    try {
      assert.equal(
        await h.db.upsertTag("owner", {
          name: "film",
          color: "#ff7b71",
          icon: "Film",
        }),
        true,
      );
      assert.equal(
        await h.db.upsertTag(
          "owner",
          { name: "cinema", color: "#ff7b71", icon: "Film" },
          "film",
        ),
        true,
      );
      assert.equal(
        (await h.db.read("owner")).tags.some((t) => t.name === "cinema"),
        true,
      );
      assert.equal(
        await h.db.upsertTag(
          "owner",
          { name: "film", color: "#ff7b71", icon: "Film" },
          "cinema",
        ),
        true,
      );
      const created = {
        id: crypto.randomUUID(),
        title: "Wildwood",
        author: "Travis Knight",
        description: "Stop-motion fantasy",
        image: "https://example.com/cover.jpg",
        date: "2026",
        tags: ["film", "animation"],
        added: Date.now(),
        links: [
          { name: "IMDb", url: "https://www.imdb.com/title/tt2056785/" },
          {
            name: "Letterboxd",
            url: "https://letterboxd.com/film/wildwood-2026/",
          },
        ],
      };
      assert.equal(await h.db.upsertItem("owner", created), true);
      let library = await h.db.read("owner");
      assert.equal(library.items.length, 1);
      assert.deepEqual(library.items[0].links, created.links);
      assert.ok(library.tags.some((t) => t.name === "animation"));
      assert.equal(typeof library.items[0].added, "number");

      const edited = {
        ...created,
        title: "Wildwood (edited)",
        tags: ["film"],
        links: [
          ...created.links,
          {
            name: "FilmAffinity",
            url: "https://www.filmaffinity.com/us/film119235.html",
          },
        ],
      };
      assert.equal(await h.db.upsertItem("owner", edited), true);
      library = await h.db.read("owner");
      assert.equal(library.items[0].title, "Wildwood (edited)");
      assert.equal(library.items[0].links.length, 3);
      assert.deepEqual(library.items[0].tags, ["film"]);

      assert.equal(await h.db.removeTag("owner", "animation"), true);
      library = await h.db.read("owner");
      assert.equal(
        library.tags.some((t) => t.name === "animation"),
        false,
      );

      const saved = await h.db.upsertFilter("owner", {
        id: crypto.randomUUID(),
        name: "Movies",
        query: ".film",
        shared: true,
      });
      assert.equal(saved?.slug, "film");
      const shared = await h.db.findPublic("owner", saved.slug);
      assert.equal(shared.name, "Movies");
      assert.equal(shared.library.items.length, 1);
      assert.equal(shared.library.items[0].title, "Wildwood (edited)");
      assert.deepEqual(shared.library.filters, []);

      assert.equal(await h.db.deleteItem("owner", created.id), true);
      library = await h.db.read("owner");
      assert.equal(library.items.length, 0);
      assert.equal(
        (await h.db.findPublic("owner", saved.slug)).library.items.length,
        0,
      );
    } finally {
      await h.close();
    }
  },
);
