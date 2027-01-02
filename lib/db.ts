import { randomUUID } from "node:crypto";
import { type DatabaseSync, type SQLInputValue } from "node:sqlite";
import { types, type Pool, type PoolClient } from "pg";
import {
  isTagQuery,
  itemSchema,
  librarySchema,
  applyOrder,
  parseQuery,
  searchText,
  updateTagQuery,
  type Item,
  type Library,
  type Saved,
  type Tag,
} from "./model.ts";
import { hashToken, mintToken } from "./tokens.ts";
import {
  dedupeHandle,
  slugFromQuery,
  usernameFromName,
  validSlug,
  validUsername,
} from "./handles.ts";

// Millisecond timestamps exceed 32-bit INTEGER; node-pg returns int8 as strings
// by default, but the app expects JS numbers for `added`.
types.setTypeParser(types.builtins.INT8, (value) => Number(value));

const tables = `
CREATE TABLE IF NOT EXISTS linklist_tags (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  color TEXT,
  icon TEXT,
  position INTEGER,
  UNIQUE (owner_id, name)
);

CREATE TABLE IF NOT EXISTS linklist_filters (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  query TEXT NOT NULL,
  token TEXT UNIQUE,
  position INTEGER,
  icon TEXT,
  color TEXT,
  slug TEXT
);
CREATE INDEX IF NOT EXISTS linklist_filters_owner
  ON linklist_filters (owner_id);

CREATE TABLE IF NOT EXISTS linklist_username_aliases (
  username TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS linklist_slug_aliases (
  owner_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  filter_id TEXT NOT NULL,
  PRIMARY KEY (owner_id, slug)
);

CREATE TABLE IF NOT EXISTS linklist_api_tokens (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at BIGINT NOT NULL,
  last_used_at BIGINT
);
CREATE INDEX IF NOT EXISTS linklist_api_tokens_owner
  ON linklist_api_tokens (owner_id);
`;

/** SQLite: links + tag_ids as JSON text arrays; search is plain text (no index). */
export const sqliteSchema = `
CREATE TABLE IF NOT EXISTS linklist_items (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  date TEXT,
  recommended TEXT NOT NULL DEFAULT '',
  added BIGINT NOT NULL,
  links TEXT NOT NULL,
  tag_ids TEXT NOT NULL DEFAULT '[]',
  search TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS linklist_items_owner_added
  ON linklist_items (owner_id, added);
${tables}
`;

/**
 * Postgres: jsonb links, text[] tag ids with GIN for @> / && tag filters,
 * and a maintained `search` column with a trigram GIN index for ILIKE.
 * Match uses AND across .tag terms (contains-all), so @> is the primary path.
 * Accent/case folding is done in app code (unaccent is not IMMUTABLE).
 * `added` is BIGINT (ms timestamps overflow 32-bit INTEGER).
 */
export const postgresSchema = `
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TABLE IF NOT EXISTS linklist_items (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  date TEXT,
  recommended TEXT NOT NULL DEFAULT '',
  added BIGINT NOT NULL,
  links JSONB NOT NULL,
  tag_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  search TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS linklist_items_owner_added
  ON linklist_items (owner_id, added);
CREATE INDEX IF NOT EXISTS linklist_items_tag_ids
  ON linklist_items USING GIN (tag_ids);
CREATE INDEX IF NOT EXISTS linklist_items_search
  ON linklist_items USING GIN (search gin_trgm_ops);
${tables}
`;

/** Widen columns created by older deploys; safe when already BIGINT / empty. */
export const postgresMigrate = `
ALTER TABLE linklist_items ALTER COLUMN added TYPE BIGINT;
ALTER TABLE linklist_items ADD COLUMN IF NOT EXISTS recommended TEXT NOT NULL DEFAULT '';
ALTER TABLE linklist_tags ADD COLUMN IF NOT EXISTS position integer;
ALTER TABLE linklist_filters ADD COLUMN IF NOT EXISTS position integer;
ALTER TABLE linklist_filters ADD COLUMN IF NOT EXISTS icon text;
ALTER TABLE linklist_filters ADD COLUMN IF NOT EXISTS color text;
ALTER TABLE linklist_filters ADD COLUMN IF NOT EXISTS slug text;
CREATE UNIQUE INDEX IF NOT EXISTS linklist_filters_owner_slug
  ON linklist_filters (owner_id, slug);
UPDATE linklist_tags AS target
SET position = ranked.position
FROM (
  SELECT missing.id,
    COALESCE(base.max_pos, -1) + missing.n AS position
  FROM (
    SELECT id, owner_id,
      ROW_NUMBER() OVER (PARTITION BY owner_id ORDER BY ctid) AS n
    FROM linklist_tags
    WHERE position IS NULL
  ) AS missing
  LEFT JOIN (
    SELECT owner_id, MAX(position) AS max_pos
    FROM linklist_tags
    GROUP BY owner_id
  ) AS base ON base.owner_id = missing.owner_id
) AS ranked
WHERE target.id = ranked.id AND target.position IS NULL;
UPDATE linklist_filters AS target
SET position = ranked.position
FROM (
  SELECT missing.id,
    COALESCE(base.max_pos, -1) + missing.n AS position
  FROM (
    SELECT id, owner_id,
      ROW_NUMBER() OVER (PARTITION BY owner_id ORDER BY ctid) AS n
    FROM linklist_filters
    WHERE position IS NULL
  ) AS missing
  LEFT JOIN (
    SELECT owner_id, MAX(position) AS max_pos
    FROM linklist_filters
    GROUP BY owner_id
  ) AS base ON base.owner_id = missing.owner_id
) AS ranked
WHERE target.id = ranked.id AND target.position IS NULL;
`;

/** SQLite has no ADD COLUMN IF NOT EXISTS; add missing columns only. */
export function migrateSqlite(local: DatabaseSync) {
  const add = (table: string, column: string, type: string) => {
    const columns = local.prepare(`PRAGMA table_info(${table})`).all() as {
      name: string;
    }[];
    if (!columns.some((entry) => entry.name === column))
      local.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  };
  for (const table of ["linklist_tags", "linklist_filters"] as const)
    add(table, "position", "integer");
  add("linklist_filters", "icon", "text");
  add("linklist_filters", "color", "text");
  add("linklist_filters", "slug", "text");
  local.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS linklist_filters_owner_slug ON linklist_filters (owner_id, slug)",
  );
  const items = local
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='linklist_items'",
    )
    .get();
  if (items) add("linklist_items", "recommended", "TEXT NOT NULL DEFAULT ''");
  local.exec(`
    UPDATE linklist_tags
    SET position = (
      SELECT COALESCE(MAX(position), -1) FROM linklist_tags AS placed
      WHERE placed.owner_id = linklist_tags.owner_id
    ) + (
      SELECT COUNT(*) FROM linklist_tags AS earlier
      WHERE earlier.owner_id = linklist_tags.owner_id
        AND earlier.position IS NULL
        AND earlier.rowid <= linklist_tags.rowid
    )
    WHERE position IS NULL;
    UPDATE linklist_filters
    SET position = (
      SELECT COALESCE(MAX(position), -1) FROM linklist_filters AS placed
      WHERE placed.owner_id = linklist_filters.owner_id
    ) + (
      SELECT COUNT(*) FROM linklist_filters AS earlier
      WHERE earlier.owner_id = linklist_filters.owner_id
        AND earlier.position IS NULL
        AND earlier.rowid <= linklist_filters.rowid
    )
    WHERE position IS NULL;
  `);
}

/** @deprecated use sqliteSchema / postgresSchema */
export const schema = sqliteSchema;

type Row = Record<string, unknown>;
type Result = { rows: Row[]; changes: number };
type Exec = {
  run: (text: string, params?: unknown[]) => Result | Promise<Result>;
};

function tagRow(row: Row): Tag {
  const tag: Tag = { name: String(row.name) };
  if (row.color) tag.color = String(row.color);
  if (row.icon) tag.icon = String(row.icon);
  return tag;
}

function parseLinks(value: unknown): Item["links"] {
  const raw = typeof value === "string" ? JSON.parse(value) : value;
  return itemSchema.shape.links.parse(raw);
}

function parseTagIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    const raw = JSON.parse(value);
    if (!Array.isArray(raw)) throw new Error("Invalid tag_ids");
    return raw.map(String);
  }
  return [];
}

function itemRow(row: Row, tags: string[]): Item {
  const item: Item = {
    id: String(row.id),
    title: String(row.title),
    author: String(row.author ?? ""),
    description: String(row.description ?? ""),
    image: String(row.image ?? ""),
    tags,
    added: Number(row.added),
    links: parseLinks(row.links),
    recommended: String(row.recommended ?? ""),
  };
  if (row.date) item.date = String(row.date);
  return item;
}

function sqlite(local: DatabaseSync) {
  function run(text: string, params: unknown[] = []): Result {
    const statement = local.prepare(text.replace(/\$\d+/g, "?"));
    const values = params as SQLInputValue[];
    if (/^\s*SELECT/i.test(text)) {
      const rows = statement.all(...values) as Row[];
      return { rows, changes: 0 };
    }
    const info = statement.run(...values);
    return { rows: [], changes: Number(info.changes) };
  }
  return {
    run,
    async transaction<T>(fn: (exec: Exec) => Promise<T>) {
      local.exec("BEGIN");
      try {
        const value = await fn({ run });
        local.exec("COMMIT");
        return value;
      } catch (error) {
        local.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function postgres(pool: Pool, client?: PoolClient) {
  const target = client ?? pool;
  async function run(text: string, params: unknown[] = []): Promise<Result> {
    const result = await target.query(text, params);
    return { rows: result.rows as Row[], changes: result.rowCount ?? 0 };
  }
  return {
    run,
    async transaction<T>(fn: (exec: Exec) => Promise<T>) {
      if (client) return fn({ run });
      const connected = await pool.connect();
      try {
        await connected.query("BEGIN");
        const value = await fn(postgres(pool, connected));
        await connected.query("COMMIT");
        return value;
      } catch (error) {
        await connected.query("ROLLBACK");
        throw error;
      } finally {
        connected.release();
      }
    },
  };
}

type Db = ReturnType<typeof sqlite> | ReturnType<typeof postgres>;

export function createStore(local: DatabaseSync | null, pool: Pool | null) {
  const db: Db = local ? sqlite(local) : postgres(pool!);

  async function ownerTagNames(owner: string) {
    return (
      await db.run("SELECT name FROM linklist_tags WHERE owner_id=$1", [owner])
    ).rows.map((row) => String(row.name));
  }

  async function read(owner: string): Promise<Library> {
    const items = (
      await db.run(
        "SELECT id,title,author,description,image,date,recommended,added,links,tag_ids FROM linklist_items WHERE owner_id=$1 ORDER BY added DESC",
        [owner],
      )
    ).rows;
    const tags = (
      await db.run(
        "SELECT id,name,color,icon FROM linklist_tags WHERE owner_id=$1 ORDER BY position, name",
        [owner],
      )
    ).rows;
    const filters = (
      await db.run(
        "SELECT id,name,query,token,icon,color,slug FROM linklist_filters WHERE owner_id=$1 ORDER BY position, name",
        [owner],
      )
    ).rows;
    const nameById = new Map(tags.map((t) => [String(t.id), String(t.name)]));
    return librarySchema.parse({
      items: items.map((row) => {
        const names = parseTagIds(row.tag_ids)
          .map((id) => nameById.get(id))
          .filter((name): name is string => Boolean(name));
        return itemRow(row, names);
      }),
      tags: tags.map(tagRow),
      filters: filters.map((row) => {
        const filter: Saved = {
          id: String(row.id),
          name: String(row.name),
          query: String(row.query),
          token: row.token == null ? null : String(row.token),
        };
        if (row.icon) filter.icon = String(row.icon);
        if (row.color) filter.color = String(row.color);
        if (row.slug) filter.slug = String(row.slug);
        return filter;
      }),
    });
  }

  async function ownedItem(exec: Exec, owner: string, id: string) {
    const row = (
      await exec.run("SELECT owner_id FROM linklist_items WHERE id=$1", [id])
    ).rows[0];
    return row ? String(row.owner_id) === owner : null;
  }

  async function ensureTags(exec: Exec, owner: string, names: string[]) {
    const unique = [...new Set(names)];
    const byName = new Map<string, string>();
    if (unique.length) {
      const existing = (
        await exec.run(
          `SELECT id,name FROM linklist_tags WHERE owner_id=$1 AND name IN (${unique.map((_, i) => `$${i + 2}`).join(",")})`,
          [owner, ...unique],
        )
      ).rows;
      for (const row of existing) byName.set(String(row.name), String(row.id));
    }
    for (const name of unique) {
      if (byName.has(name)) continue;
      const id = randomUUID();
      await exec.run(
        "INSERT INTO linklist_tags (id,owner_id,name,position) VALUES ($1,$2,$3,$4)",
        [id, owner, name, await nextPosition(exec, "linklist_tags", owner)],
      );
      byName.set(name, id);
    }
    return byName;
  }

  /** Resolve names to ids and reject any id that is not owned. */
  async function ownedTagIds(exec: Exec, owner: string, names: string[]) {
    const byName = await ensureTags(exec, owner, names);
    const ids = names.map((name) => byName.get(name)!);
    if (!ids.length) return ids;
    const rows = (
      await exec.run(
        `SELECT id FROM linklist_tags WHERE owner_id=$1 AND id IN (${ids.map((_, i) => `$${i + 2}`).join(",")})`,
        [owner, ...ids],
      )
    ).rows;
    if (rows.length !== new Set(ids).size) return null;
    return ids;
  }

  async function upsertItem(owner: string, item: Item) {
    const owned = await ownedItem(db, owner, item.id);
    if (owned === false) return false;
    try {
      return await db.transaction(async (exec) => {
        const tagIds = await ownedTagIds(exec, owner, item.tags);
        if (!tagIds) throw new Error("FOREIGN_TAG");
        // Always stringify links: node-pg treats JS arrays as Postgres array
        // literals, which breaks jsonb (and SQLite stores JSON text).
        const links = JSON.stringify(item.links);
        // tag_ids is text[] on Postgres (native JS array) and JSON text on SQLite.
        const storedTags = local ? JSON.stringify(tagIds) : tagIds;
        const search = searchText(item);
        await exec.run(
          `INSERT INTO linklist_items
            (id,owner_id,title,author,description,image,date,recommended,added,links,tag_ids,search)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           ON CONFLICT(id) DO UPDATE SET
            title=excluded.title,
            author=excluded.author,
            description=excluded.description,
            image=excluded.image,
            date=excluded.date,
            recommended=excluded.recommended,
            added=excluded.added,
            links=excluded.links,
            tag_ids=excluded.tag_ids,
            search=excluded.search
           WHERE linklist_items.owner_id=excluded.owner_id`,
          [
            item.id,
            owner,
            item.title,
            item.author,
            item.description,
            item.image,
            item.date ?? null,
            item.recommended ?? "",
            item.added,
            links,
            storedTags,
            search,
          ],
        );
        return true;
      });
    } catch (error) {
      if (error instanceof Error && error.message === "FOREIGN_TAG")
        return false;
      throw error;
    }
  }

  async function deleteItem(owner: string, id: string) {
    return (
      (
        await db.run("DELETE FROM linklist_items WHERE id=$1 AND owner_id=$2", [
          id,
          owner,
        ])
      ).changes === 1
    );
  }

  async function upsertTag(owner: string, tag: Tag, old?: string) {
    return db.transaction(async (exec) => {
      if (!old) {
        const exists = (
          await exec.run(
            "SELECT id FROM linklist_tags WHERE owner_id=$1 AND name=$2",
            [owner, tag.name],
          )
        ).rows[0];
        if (exists) return false;
        await exec.run(
          "INSERT INTO linklist_tags (id,owner_id,name,color,icon,position) VALUES ($1,$2,$3,$4,$5,$6)",
          [
            randomUUID(),
            owner,
            tag.name,
            tag.color ?? null,
            tag.icon ?? null,
            await nextPosition(exec, "linklist_tags", owner),
          ],
        );
        return true;
      }
      const row = (
        await exec.run(
          "SELECT id FROM linklist_tags WHERE owner_id=$1 AND name=$2",
          [owner, old],
        )
      ).rows[0];
      if (!row) return false;
      if (tag.name !== old) {
        const clash = (
          await exec.run(
            "SELECT id FROM linklist_tags WHERE owner_id=$1 AND name=$2",
            [owner, tag.name],
          )
        ).rows[0];
        if (clash) return false;
      }
      await exec.run(
        "UPDATE linklist_tags SET name=$1, color=$2, icon=$3 WHERE id=$4 AND owner_id=$5",
        [tag.name, tag.color ?? null, tag.icon ?? null, String(row.id), owner],
      );
      if (tag.name !== old) {
        const filters = (
          await exec.run(
            "SELECT id,query FROM linklist_filters WHERE owner_id=$1",
            [owner],
          )
        ).rows;
        for (const filter of filters) {
          const query = updateTagQuery(String(filter.query), old, tag.name);
          if (query === filter.query) continue;
          await exec.run(
            "UPDATE linklist_filters SET query=$1 WHERE id=$2 AND owner_id=$3",
            [query, String(filter.id), owner],
          );
        }
      }
      return true;
    });
  }

  async function stripTagId(exec: Exec, owner: string, tagId: string) {
    if (local) {
      const rows = (
        await exec.run(
          "SELECT id, tag_ids FROM linklist_items WHERE owner_id=$1",
          [owner],
        )
      ).rows;
      for (const row of rows) {
        const ids = parseTagIds(row.tag_ids);
        if (!ids.includes(tagId)) continue;
        const next = ids.filter((id) => id !== tagId);
        await exec.run(
          "UPDATE linklist_items SET tag_ids=$1 WHERE id=$2 AND owner_id=$3",
          [JSON.stringify(next), String(row.id), owner],
        );
      }
      return;
    }
    await exec.run(
      "UPDATE linklist_items SET tag_ids = array_remove(tag_ids, $1) WHERE owner_id=$2 AND $1 = ANY(tag_ids)",
      [tagId, owner],
    );
  }

  async function removeTag(owner: string, name: string) {
    return db.transaction(async (exec) => {
      const row = (
        await exec.run(
          "SELECT id FROM linklist_tags WHERE owner_id=$1 AND name=$2",
          [owner, name],
        )
      ).rows[0];
      if (!row) return false;
      const tagId = String(row.id);
      await stripTagId(exec, owner, tagId);
      const filters = (
        await exec.run(
          "SELECT id,query FROM linklist_filters WHERE owner_id=$1",
          [owner],
        )
      ).rows;
      for (const filter of filters) {
        const query = updateTagQuery(String(filter.query), name);
        if (query === filter.query) continue;
        if (!query) {
          await exec.run(
            "DELETE FROM linklist_filters WHERE id=$1 AND owner_id=$2",
            [String(filter.id), owner],
          );
          continue;
        }
        await exec.run(
          "UPDATE linklist_filters SET query=$1, token=NULL WHERE id=$2 AND owner_id=$3",
          [query, String(filter.id), owner],
        );
      }
      await exec.run("DELETE FROM linklist_tags WHERE id=$1 AND owner_id=$2", [
        tagId,
        owner,
      ]);
      return true;
    });
  }

  async function takenSlugs(exec: Exec, owner: string, exceptFilter?: string) {
    const taken = new Set<string>();
    const filters = (
      await exec.run(
        "SELECT id,slug FROM linklist_filters WHERE owner_id=$1 AND slug IS NOT NULL",
        [owner],
      )
    ).rows;
    for (const row of filters) {
      if (exceptFilter && String(row.id) === exceptFilter) continue;
      taken.add(String(row.slug));
    }
    const aliases = (
      await exec.run(
        "SELECT slug,filter_id FROM linklist_slug_aliases WHERE owner_id=$1",
        [owner],
      )
    ).rows;
    for (const row of aliases) {
      if (exceptFilter && String(row.filter_id) === exceptFilter) continue;
      taken.add(String(row.slug));
    }
    return taken;
  }

  async function upsertFilter(owner: string, filter: Saved) {
    return db.transaction(async (exec) => {
      const existing = (
        await exec.run(
          "SELECT owner_id,slug FROM linklist_filters WHERE id=$1",
          [filter.id],
        )
      ).rows[0];
      if (existing && String(existing.owner_id) !== owner) return null;
      let slug = existing?.slug == null ? null : String(existing.slug);
      if (filter.token) {
        const requested = filter.slug ? validSlug(filter.slug) : null;
        if (filter.slug && !requested) throw Error("Enter a valid link slug.");
        if (requested && requested !== slug) {
          const taken = await takenSlugs(exec, owner, filter.id);
          if (taken.has(requested))
            throw Error("That link slug is already used.");
          if (slug) {
            await exec.run(
              "DELETE FROM linklist_slug_aliases WHERE owner_id=$1 AND slug=$2",
              [owner, requested],
            );
            await exec.run(
              `INSERT INTO linklist_slug_aliases (owner_id,slug,filter_id)
               VALUES ($1,$2,$3)
               ON CONFLICT(owner_id, slug) DO UPDATE SET filter_id=excluded.filter_id`,
              [owner, slug, filter.id],
            );
          }
          slug = requested;
        } else if (!slug) {
          slug = dedupeHandle(
            slugFromQuery(filter.query),
            await takenSlugs(exec, owner, filter.id),
            60,
          );
        }
      }
      await exec.run(
        `INSERT INTO linklist_filters (id,owner_id,name,query,token,position,icon,color,slug)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT(id) DO UPDATE SET
           name=excluded.name,
           query=excluded.query,
           token=excluded.token,
           icon=excluded.icon,
           color=excluded.color,
           slug=excluded.slug
         WHERE linklist_filters.owner_id=excluded.owner_id`,
        [
          filter.id,
          owner,
          filter.name,
          filter.query,
          filter.token,
          await nextPosition(exec, "linklist_filters", owner),
          filter.icon ?? null,
          filter.color ?? null,
          slug,
        ],
      );
      const saved: Saved = {
        id: filter.id,
        name: filter.name,
        query: filter.query,
        token: filter.token,
      };
      if (filter.icon) saved.icon = filter.icon;
      if (filter.color) saved.color = filter.color;
      if (slug) saved.slug = slug;
      return saved;
    });
  }

  async function deleteFilter(owner: string, id: string) {
    return db.transaction(async (exec) => {
      await exec.run(
        "DELETE FROM linklist_slug_aliases WHERE owner_id=$1 AND filter_id=$2",
        [owner, id],
      );
      return (
        (
          await exec.run(
            "DELETE FROM linklist_filters WHERE id=$1 AND owner_id=$2",
            [id, owner],
          )
        ).changes === 1
      );
    });
  }

  async function findPublic(token: string) {
    const filter = (
      await db.run(
        "SELECT owner_id,name,query FROM linklist_filters WHERE token=$1",
        [token],
      )
    ).rows[0];
    if (!filter) return null;
    const owner = String(filter.owner_id);
    const name = String(filter.name);
    const query = String(filter.query);
    const empty = {
      name,
      library: { items: [] as Item[], tags: [] as Tag[], filters: [] },
    };
    if (!isTagQuery(query)) return empty;
    const groups = parseQuery(query);
    const tagRows = (
      await db.run(
        "SELECT id,name,color,icon FROM linklist_tags WHERE owner_id=$1 ORDER BY position, name",
        [owner],
      )
    ).rows;
    const idByName = new Map(
      tagRows.map((row) => [String(row.name), String(row.id)]),
    );
    const params: unknown[] = [owner];
    const orSql: string[] = [];
    const pg = !local;
    for (const group of groups) {
      const ids = group.tags.map((tag) => idByName.get(tag));
      if (ids.some((id) => !id)) {
        orSql.push(pg ? "FALSE" : "0");
        continue;
      }
      if (pg) {
        params.push(ids);
        orSql.push(`tag_ids @> $${params.length}::text[]`);
      } else {
        const placeholders = ids.map((id) => {
          params.push(id);
          return `$${params.length}`;
        });
        params.push(ids.length);
        orSql.push(
          `(SELECT COUNT(DISTINCT value) FROM json_each(tag_ids) WHERE value IN (${placeholders.join(",")})) = $${params.length}`,
        );
      }
    }
    const rows = (
      await db.run(
        `SELECT id,title,author,description,image,date,recommended,added,links,tag_ids
         FROM linklist_items
         WHERE owner_id=$1 AND (${orSql.join(" OR ")})
         ORDER BY added DESC`,
        params,
      )
    ).rows;
    const nameById = new Map(
      tagRows.map((row) => [String(row.id), String(row.name)]),
    );
    const items = rows.map((row) => {
      const names = parseTagIds(row.tag_ids)
        .map((id) => nameById.get(id))
        .filter((tag): tag is string => Boolean(tag));
      return itemRow(row, names);
    });
    const used = new Set(items.flatMap((item) => item.tags));
    return {
      name,
      library: {
        items,
        tags: tagRows.map(tagRow).filter((tag) => used.has(tag.name)),
        filters: [],
      },
    };
  }

  async function findPublicPreview(token: string) {
    const shared = await findPublic(token);
    if (!shared) return null;
    const filter = (
      await db.run("SELECT owner_id FROM linklist_filters WHERE token=$1", [
        token,
      ])
    ).rows[0];
    let ownerName = "";
    try {
      const user = filter
        ? (
            await db.run("SELECT name FROM linklist_user WHERE id=$1", [
              String(filter.owner_id),
            ])
          ).rows[0]
        : null;
      ownerName = String(user?.name ?? "").trim();
    } catch {
      ownerName = "";
    }
    return {
      name: shared.name,
      ownerName,
      count: shared.library.items.length,
    };
  }

  async function createApiToken(owner: string, name: string) {
    const id = randomUUID();
    const token = mintToken();
    const createdAt = Date.now();
    await db.run(
      `INSERT INTO linklist_api_tokens
        (id,owner_id,name,token_hash,created_at,last_used_at)
       VALUES ($1,$2,$3,$4,$5,NULL)`,
      [id, owner, name, hashToken(token), createdAt],
    );
    return {
      token,
      id,
      name,
      createdAt,
      lastUsedAt: null as number | null,
    };
  }

  async function listApiTokens(owner: string) {
    const rows = (
      await db.run(
        `SELECT id,name,created_at,last_used_at FROM linklist_api_tokens
         WHERE owner_id=$1 ORDER BY created_at DESC`,
        [owner],
      )
    ).rows;
    return rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      createdAt: Number(row.created_at),
      lastUsedAt: row.last_used_at == null ? null : Number(row.last_used_at),
    }));
  }

  async function revokeApiToken(owner: string, id: string) {
    return (
      (
        await db.run(
          "DELETE FROM linklist_api_tokens WHERE id=$1 AND owner_id=$2",
          [id, owner],
        )
      ).changes === 1
    );
  }

  /** Resolve a raw bearer token to its owner id and bump last_used_at. */
  async function touchApiToken(token: string) {
    const row = (
      await db.run(
        "SELECT id,owner_id FROM linklist_api_tokens WHERE token_hash=$1",
        [hashToken(token)],
      )
    ).rows[0];
    if (!row) return null;
    const now = Date.now();
    await db.run("UPDATE linklist_api_tokens SET last_used_at=$1 WHERE id=$2", [
      now,
      String(row.id),
    ]);
    return String(row.owner_id);
  }

  async function userProfile(id: string) {
    const row = (
      await db.run(
        "SELECT id,name,email,username FROM linklist_user WHERE id=$1",
        [id],
      )
    ).rows[0];
    if (!row) return null;
    const username = row.username
      ? String(row.username)
      : await ensureUsername(id);
    return {
      id: String(row.id),
      name: String(row.name),
      email: String(row.email),
      username,
    };
  }

  async function takenUsernames(exec: Exec, exceptOwner?: string) {
    const taken = new Set<string>();
    const users = (
      await exec.run(
        "SELECT id,username FROM linklist_user WHERE username IS NOT NULL",
      )
    ).rows;
    for (const row of users) {
      if (exceptOwner && String(row.id) === exceptOwner) continue;
      taken.add(String(row.username));
    }
    const aliases = (
      await exec.run("SELECT username,owner_id FROM linklist_username_aliases")
    ).rows;
    for (const row of aliases) {
      if (exceptOwner && String(row.owner_id) === exceptOwner) continue;
      taken.add(String(row.username));
    }
    return taken;
  }

  async function ensureUsername(owner: string) {
    const row = (
      await db.run("SELECT name,username FROM linklist_user WHERE id=$1", [
        owner,
      ])
    ).rows[0];
    if (!row) return null;
    if (row.username) return String(row.username);
    const username = dedupeHandle(
      usernameFromName(String(row.name ?? "")),
      await takenUsernames(db),
      30,
    );
    await db.run(
      "UPDATE linklist_user SET username=$1 WHERE id=$2 AND (username IS NULL OR username='')",
      [username, owner],
    );
    const saved = (
      await db.run("SELECT username FROM linklist_user WHERE id=$1", [owner])
    ).rows[0];
    return saved?.username ? String(saved.username) : username;
  }

  async function usernameAvailable(username: string, owner?: string) {
    const value = validUsername(username);
    if (!value) return false;
    const taken = await takenUsernames(db, owner);
    return !taken.has(value);
  }

  async function setUsername(owner: string, username: string) {
    const value = validUsername(username);
    if (!value) throw Error("Enter a valid username.");
    return db.transaction(async (exec) => {
      const current = await ensureUsername(owner);
      if (!current) throw Error("Sign in to change your username.");
      if (value === current) return value;
      const taken = await takenUsernames(exec, owner);
      if (taken.has(value)) throw Error("That username is taken.");
      await exec.run(
        "DELETE FROM linklist_username_aliases WHERE username=$1 AND owner_id=$2",
        [value, owner],
      );
      await exec.run(
        `INSERT INTO linklist_username_aliases (username,owner_id)
         VALUES ($1,$2)
         ON CONFLICT(username) DO UPDATE SET owner_id=excluded.owner_id`,
        [current, owner],
      );
      await exec.run("UPDATE linklist_user SET username=$1 WHERE id=$2", [
        value,
        owner,
      ]);
      return value;
    });
  }

  async function resolveUsername(username: string) {
    const value = String(username ?? "")
      .trim()
      .toLowerCase();
    if (!value) return null;
    const current = (
      await db.run(
        "SELECT id,name,username FROM linklist_user WHERE username=$1",
        [value],
      )
    ).rows[0];
    if (current)
      return {
        id: String(current.id),
        name: String(current.name ?? ""),
        username: String(current.username),
        redirect: false,
      };
    const alias = (
      await db.run(
        "SELECT owner_id FROM linklist_username_aliases WHERE username=$1",
        [value],
      )
    ).rows[0];
    if (!alias) return null;
    const owner = (
      await db.run("SELECT id,name,username FROM linklist_user WHERE id=$1", [
        String(alias.owner_id),
      ])
    ).rows[0];
    if (!owner?.username) return null;
    return {
      id: String(owner.id),
      name: String(owner.name ?? ""),
      username: String(owner.username),
      redirect: true,
    };
  }

  async function resolvePublicList(username: string, slug: string) {
    const profile = await resolveUsername(username);
    if (!profile) return null;
    const wanted = String(slug ?? "")
      .trim()
      .toLowerCase();
    const current = (
      await db.run(
        "SELECT id,slug,token FROM linklist_filters WHERE owner_id=$1 AND slug=$2",
        [profile.id, wanted],
      )
    ).rows[0];
    let filter = current;
    let slugRedirect = false;
    if (!filter) {
      const alias = (
        await db.run(
          "SELECT filter_id FROM linklist_slug_aliases WHERE owner_id=$1 AND slug=$2",
          [profile.id, wanted],
        )
      ).rows[0];
      if (!alias) return null;
      filter = (
        await db.run(
          "SELECT id,slug,token FROM linklist_filters WHERE id=$1 AND owner_id=$2",
          [String(alias.filter_id), profile.id],
        )
      ).rows[0];
      slugRedirect = true;
    }
    if (!filter?.token || !filter.slug) return null;
    return {
      profile,
      token: String(filter.token),
      slug: String(filter.slug),
      redirect: profile.redirect || slugRedirect,
    };
  }

  async function listPublicLists(username: string) {
    const profile = await resolveUsername(username);
    if (!profile) return null;
    const filters = (
      await db.run(
        `SELECT name,slug,token FROM linklist_filters
         WHERE owner_id=$1 AND token IS NOT NULL AND slug IS NOT NULL
         ORDER BY position, name`,
        [profile.id],
      )
    ).rows;
    const lists = [];
    for (const row of filters) {
      const shared = await findPublic(String(row.token));
      lists.push({
        name: String(row.name),
        slug: String(row.slug),
        count: shared?.library.items.length ?? 0,
      });
    }
    return { profile, lists };
  }

  /**
   * Recompute the maintained search column from current item fields.
   * Safe to run on every startup: it only updates `search`.
   */
  async function rebuildSearch() {
    const owners = (
      await db.run("SELECT DISTINCT owner_id FROM linklist_items")
    ).rows;
    for (const row of owners) {
      const owner = String(row.owner_id);
      const library = await read(owner);
      for (const item of library.items) {
        await db.run(
          "UPDATE linklist_items SET search=$1 WHERE id=$2 AND owner_id=$3",
          [searchText(item), item.id, owner],
        );
      }
    }
  }

  async function nextPosition(
    exec: Exec,
    table: "linklist_tags" | "linklist_filters",
    owner: string,
  ) {
    const row = (
      await exec.run(
        `SELECT COALESCE(MAX(position), -1) AS n FROM ${table} WHERE owner_id=$1`,
        [owner],
      )
    ).rows[0];
    return Number(row?.n ?? -1) + 1;
  }

  async function reorderTags(owner: string, names: string[]) {
    return db.transaction(async (exec) => {
      const rows = (
        await exec.run(
          "SELECT name FROM linklist_tags WHERE owner_id=$1 ORDER BY position, name",
          [owner],
        )
      ).rows.map((row) => ({ name: String(row.name) }));
      const next = applyOrder(rows, names, (row) => row.name);
      for (const [position, row] of next.entries()) {
        await exec.run(
          "UPDATE linklist_tags SET position=$1 WHERE owner_id=$2 AND name=$3",
          [position, owner, row.name],
        );
      }
      return true;
    });
  }

  async function reorderFilters(owner: string, ids: string[]) {
    return db.transaction(async (exec) => {
      const rows = (
        await exec.run(
          "SELECT id FROM linklist_filters WHERE owner_id=$1 ORDER BY position, name",
          [owner],
        )
      ).rows.map((row) => ({ id: String(row.id) }));
      const next = applyOrder(rows, ids, (row) => row.id);
      for (const [position, row] of next.entries()) {
        await exec.run(
          "UPDATE linklist_filters SET position=$1 WHERE owner_id=$2 AND id=$3",
          [position, owner, row.id],
        );
      }
      return true;
    });
  }

  return {
    read,
    ownerTagNames,
    upsertItem,
    deleteItem,
    upsertTag,
    removeTag,
    upsertFilter,
    deleteFilter,
    reorderTags,
    reorderFilters,
    findPublic,
    findPublicPreview,
    createApiToken,
    listApiTokens,
    revokeApiToken,
    touchApiToken,
    userProfile,
    ensureUsername,
    usernameAvailable,
    setUsername,
    resolveUsername,
    resolvePublicList,
    listPublicLists,
    rebuildSearch,
  };
}

/** Add username storage after Better Auth creates linklist_user, then backfill. */
export async function ensureHandles(
  local: DatabaseSync | null,
  pool: Pool | null,
) {
  const db = local ? sqlite(local) : postgres(pool!);
  const userTable = local
    ? (
        await db.run(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='linklist_user'",
        )
      ).rows[0]
    : (
        await db.run(
          "SELECT table_name FROM information_schema.tables WHERE table_name='linklist_user'",
        )
      ).rows[0];
  if (local) {
    local.exec(`
      CREATE TABLE IF NOT EXISTS linklist_username_aliases (
        username TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS linklist_slug_aliases (
        owner_id TEXT NOT NULL,
        slug TEXT NOT NULL,
        filter_id TEXT NOT NULL,
        PRIMARY KEY (owner_id, slug)
      );
    `);
    const filters = local
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='linklist_filters'",
      )
      .get();
    if (filters) {
      const columns = local.prepare("PRAGMA table_info(linklist_filters)").all() as {
        name: string;
      }[];
      if (!columns.some((entry) => entry.name === "slug"))
        local.exec("ALTER TABLE linklist_filters ADD COLUMN slug TEXT");
    }
    if (userTable) {
      const columns = local.prepare("PRAGMA table_info(linklist_user)").all() as {
        name: string;
      }[];
      if (!columns.some((entry) => entry.name === "username"))
        local.exec("ALTER TABLE linklist_user ADD COLUMN username TEXT");
    }
  } else {
    await db.run(
      "ALTER TABLE linklist_filters ADD COLUMN IF NOT EXISTS slug text",
    );
    if (userTable)
      await db.run(
        "ALTER TABLE linklist_user ADD COLUMN IF NOT EXISTS username text",
      );
    await db.run(`CREATE TABLE IF NOT EXISTS linklist_username_aliases (
      username TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL
    )`);
    await db.run(`CREATE TABLE IF NOT EXISTS linklist_slug_aliases (
      owner_id TEXT NOT NULL,
      slug TEXT NOT NULL,
      filter_id TEXT NOT NULL,
      PRIMARY KEY (owner_id, slug)
    )`);
  }
  if (userTable) {
    const users = (
      await db.run(
        "SELECT id,name,username FROM linklist_user ORDER BY id",
      )
    ).rows;
    const taken = new Set<string>();
    for (const row of users)
      if (row.username) taken.add(String(row.username));
    const aliases = (
      await db.run("SELECT username FROM linklist_username_aliases")
    ).rows;
    for (const row of aliases) taken.add(String(row.username));
    for (const row of users) {
      if (row.username) continue;
      const username = dedupeHandle(
        usernameFromName(String(row.name ?? "")),
        taken,
        30,
      );
      taken.add(username);
      await db.run("UPDATE linklist_user SET username=$1 WHERE id=$2", [
        username,
        String(row.id),
      ]);
    }
    await db.run(
      "CREATE UNIQUE INDEX IF NOT EXISTS linklist_user_username ON linklist_user (username)",
    );
  }
  const shared = (
    await db.run(
      `SELECT id,owner_id,query,slug FROM linklist_filters
       WHERE token IS NOT NULL ORDER BY owner_id, position, name`,
    )
  ).rows;
  const slugs = new Map<string, Set<string>>();
  const remember = (owner: string, slug: string) => {
    const set = slugs.get(owner) ?? new Set<string>();
    set.add(slug);
    slugs.set(owner, set);
  };
  for (const row of (
    await db.run(
      "SELECT owner_id,slug FROM linklist_filters WHERE slug IS NOT NULL",
    )
  ).rows)
    remember(String(row.owner_id), String(row.slug));
  for (const row of (
    await db.run("SELECT owner_id,slug FROM linklist_slug_aliases")
  ).rows)
    remember(String(row.owner_id), String(row.slug));
  for (const row of shared) {
    if (row.slug) continue;
    const owner = String(row.owner_id);
    const taken = slugs.get(owner) ?? new Set<string>();
    const slug = dedupeHandle(slugFromQuery(String(row.query)), taken, 60);
    remember(owner, slug);
    await db.run("UPDATE linklist_filters SET slug=$1 WHERE id=$2", [
      slug,
      String(row.id),
    ]);
  }
  await db.run(
    "CREATE UNIQUE INDEX IF NOT EXISTS linklist_filters_owner_slug ON linklist_filters (owner_id, slug)",
  );
}

export type Store = ReturnType<typeof createStore>;
