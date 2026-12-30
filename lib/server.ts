import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { empty, librarySchema, shared, type Library } from "./model.ts";

const directory = process.env.LINKLIST_LOCAL_DIR || ".local";
const schema =
  "CREATE TABLE IF NOT EXISTS linklist_libraries (owner TEXT PRIMARY KEY, version INTEGER NOT NULL, data JSONB NOT NULL)";
function localSecret() {
  const path = directory + "/secret";
  if (!existsSync(path))
    writeFileSync(path, randomBytes(32).toString("hex"), {
      mode: 0o600,
      flag: "wx",
    });
  return readFileSync(path, "utf8");
}
export function configured() {
  return (
    Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET) ||
    (!process.env.VERCEL && !process.env.DATABASE_URL)
  );
}
async function initialize() {
  if (!configured())
    throw new Error("Missing database or authentication configuration");
  const url = process.env.DATABASE_URL;
  if (!url) mkdirSync(directory, { recursive: true });
  const local = url ? null : new DatabaseSync(directory + "/linklist.sqlite");
  const pool = url ? new Pool({ connectionString: url, max: 4 }) : null;
  const pg = pool ? drizzle(pool) : null;
  const host =
    process.env.VERCEL_ENV === "production"
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : process.env.VERCEL_URL;
  const baseURL =
    process.env.BETTER_AUTH_URL ||
    (host
      ? "https://" + host
      : "http://localhost:" + (process.env.PORT || 3000));
  const auth = betterAuth({
    database: pool ?? local!,
    secret: process.env.BETTER_AUTH_SECRET || localSecret(),
    baseURL,
    user: { modelName: "linklist_user" },
    session: { modelName: "linklist_session" },
    account: { modelName: "linklist_account" },
    verification: { modelName: "linklist_verification" },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    rateLimit: { enabled: true },
  });
  // Serialize first-use initialization across concurrent serverless instances.
  const lock = await pool?.connect();
  try {
    await lock?.query("BEGIN");
    await lock?.query("SELECT pg_advisory_xact_lock(481670203)");
    if (local) local.exec(schema);
    else await pool!.query(schema);
    const migration = await getMigrations(auth.options);
    if (
      migration.toBeCreated.length ||
      migration.toBeAdded.length ||
      migration.toBeAddedIndexes.length
    )
      await migration.runMigrations();
  } finally {
    if (lock) {
      try {
        await lock.query("ROLLBACK");
      } finally {
        lock.release();
      }
    }
  }
  function readLibrary(data: unknown) {
    return librarySchema.parse(local ? JSON.parse(String(data)) : data);
  }
  async function read(owner: string) {
    const row = local
      ? local
          .prepare("SELECT version,data FROM linklist_libraries WHERE owner=?")
          .get(owner)
      : (
          await pg!.execute(
            sql`SELECT version,data FROM linklist_libraries WHERE owner=${owner}`,
          )
        ).rows[0];
    return row
      ? {
          version: Number(row.version),
          library: readLibrary(row.data),
        }
      : { version: 0, library: empty };
  }
  async function save(owner: string, version: number, library: Library) {
    const data = JSON.stringify(library);
    if (local)
      return version === 0
        ? local
            .prepare("INSERT OR IGNORE INTO linklist_libraries VALUES (?,1,?)")
            .run(owner, data).changes === 1
        : local
            .prepare(
              "UPDATE linklist_libraries SET version=version+1,data=? WHERE owner=? AND version=?",
            )
            .run(data, owner, version).changes === 1;
    const result = await pg!.execute(
      version === 0
        ? sql`INSERT INTO linklist_libraries VALUES (${owner},1,${data}::jsonb) ON CONFLICT DO NOTHING`
        : sql`UPDATE linklist_libraries SET version=version+1,data=${data}::jsonb WHERE owner=${owner} AND version=${version}`,
    );
    return result.rowCount === 1;
  }
  async function findPublic(token: string) {
    const row = local
      ? local
          .prepare(
            "SELECT data FROM linklist_libraries, json_each(data,'$.filters') AS filters WHERE json_extract(filters.value,'$.token')=? LIMIT 1",
          )
          .get(token)
      : (
          await pg!.execute(
            sql`SELECT data FROM linklist_libraries WHERE data->'filters' @> ${JSON.stringify([{ token }])}::jsonb LIMIT 1`,
          )
        ).rows[0];
    return row ? shared(readLibrary(row.data), token) : null;
  }
  return { auth, read, save, findPublic };
}
const globalDB = globalThis as typeof globalThis & {
  linklist?: ReturnType<typeof initialize>;
};
export function db() {
  return (globalDB.linklist ??= initialize().catch((e) => {
    delete globalDB.linklist;
    throw e;
  }));
}
export async function identity(req: Request) {
  if (!configured()) return null;
  const { auth } = await db();
  return (await auth.api.getSession({ headers: req.headers }))?.user;
}
export function error(message: string, status = 400) {
  return Response.json({ message }, { status });
}
export function jsonRequest(req: Request) {
  return (
    req.headers.get("content-type")?.split(";")[0] === "application/json" &&
    req.headers.get("sec-fetch-site") !== "cross-site"
  );
}
