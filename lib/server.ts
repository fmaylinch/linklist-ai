import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { Pool } from "pg";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import {
  createStore,
  ensureHandles,
  migrateSqlite,
  postgresMigrate,
  postgresSchema,
  sqliteSchema,
} from "./db.ts";
import { bearerToken } from "./tokens.ts";

const directory = process.env.LINKLIST_LOCAL_DIR || ".local";
/** Prefer explicit verify-full so node-pg does not warn on sslmode=require aliases. */
export function postgresConnectionString(url: string) {
  const parsed = new URL(url);
  const mode = parsed.searchParams.get("sslmode");
  if (mode === "prefer" || mode === "require" || mode === "verify-ca")
    parsed.searchParams.set("sslmode", "verify-full");
  return parsed.toString();
}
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
  const pool = url
    ? new Pool({ connectionString: postgresConnectionString(url), max: 4 })
    : null;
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
    if (local) {
      local.exec(sqliteSchema);
      migrateSqlite(local);
    } else {
      await pool!.query(postgresSchema);
      await pool!.query(postgresMigrate);
    }
    const migration = await getMigrations(auth.options);
    if (
      migration.toBeCreated.length ||
      migration.toBeAdded.length ||
      migration.toBeAddedIndexes.length
    )
      await migration.runMigrations();
    await ensureHandles(local, pool);
  } finally {
    if (lock) {
      try {
        await lock.query("ROLLBACK");
      } finally {
        lock.release();
      }
    }
  }
  const store = createStore(local, pool);
  await store.rebuildSearch();
  return { auth, store };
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
/** Cookie session only — required for API token management. */
export async function sessionUser(req: Request) {
  if (!configured()) return null;
  const { auth } = await db();
  return (await auth.api.getSession({ headers: req.headers }))?.user ?? null;
}
/** Session cookie or personal API token (`Authorization: Bearer ll_…`). */
export async function identity(req: Request) {
  const session = await sessionUser(req);
  if (session) return session;
  if (!configured()) return null;
  const token = bearerToken(req.headers.get("authorization"));
  if (!token) return null;
  const { store } = await db();
  const ownerId = await store.touchApiToken(token);
  if (!ownerId) return null;
  return store.userProfile(ownerId);
}
export function error(message: string, status = 400) {
  return Response.json({ message }, { status });
}
export function jsonRequest(req: Request) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return false;
  // Cookie sessions stay same-site; personal API tokens authenticate the request.
  if (bearerToken(req.headers.get("authorization"))) return true;
  return req.headers.get("sec-fetch-site") !== "cross-site";
}
