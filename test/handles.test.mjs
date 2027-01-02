import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  dedupeHandle,
  profileDescription,
  profileTitle,
  slugFromQuery,
  usernameError,
  usernameFromName,
  validSlug,
  validUsername,
} from "../lib/handles.ts";
import {
  createStore,
  ensureHandles,
  migrateSqlite,
  sqliteSchema,
} from "../lib/db.ts";

test("usernames and list slugs follow the public handle rules", () => {
  assert.equal(validUsername("Ferran"), "ferran");
  assert.equal(usernameError("ab"), "Usernames must be 3 to 30 characters.");
  assert.equal(
    usernameError("-ferran"),
    "Use lowercase letters, numbers, and single hyphens.",
  );
  assert.equal(
    usernameError("ferran--m"),
    "Use lowercase letters, numbers, and single hyphens.",
  );
  assert.equal(usernameError("admin"), "That username is reserved.");
  assert.equal(usernameError("share"), "That username is reserved.");
  assert.equal(validSlug("film-tv"), "film-tv");
  assert.equal(validSlug("tv"), "tv");
  assert.equal(slugFromQuery(".film | .tv"), "film-tv");
  assert.equal(slugFromQuery(".film .animation or .tv"), "film-animation-tv");
  assert.equal(usernameFromName("Ferran Maylinch"), "ferran-maylinch");
  assert.equal(usernameFromName("Al"), "user");
  assert.equal(dedupeHandle("ferran", new Set(["ferran"]), 30), "ferran-2");
  assert.equal(
    profileTitle("Ferran", "ferran"),
    "Ferran (@ferran) · MayLinks",
  );
  assert.equal(
    profileDescription("Ferran", 2),
    "Ferran's public lists on MayLinks · 2 lists",
  );
});

test("username and slug aliases resolve to the current public URL", async () => {
  const local = new DatabaseSync(":memory:");
  local.exec(sqliteSchema);
  migrateSqlite(local);
  local.exec(`
    CREATE TABLE linklist_user (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL
    );
    INSERT INTO linklist_user (id, name, email)
    VALUES ('owner', 'Ferran', 'ferran@example.com');
  `);
  await ensureHandles(local, null);
  const db = createStore(local, null);
  assert.equal(await db.ensureUsername("owner"), "ferran");
  const id = "11111111-1111-4111-8111-111111111111";
  const token = "22222222-2222-4222-8222-222222222222";
  const saved = await db.upsertFilter("owner", {
    id,
    name: "Watch",
    query: ".film | .tv",
    token,
  });
  assert.equal(saved?.slug, "film-tv");
  await db.setUsername("owner", "ferran-m");
  const renamed = await db.resolveUsername("ferran");
  assert.equal(renamed?.username, "ferran-m");
  assert.equal(renamed?.redirect, true);
  assert.equal(await db.usernameAvailable("ferran", "other"), false);
  assert.equal(await db.usernameAvailable("ferran", "owner"), true);
  await db.setUsername("owner", "ferran");
  assert.equal((await db.resolveUsername("ferran"))?.redirect, false);
  assert.equal((await db.resolveUsername("ferran-m"))?.username, "ferran");
  const again = await db.upsertFilter("owner", {
    id,
    name: "Watch",
    query: ".film | .tv",
    token,
    slug: "movies",
  });
  assert.equal(again?.slug, "movies");
  const oldSlug = await db.resolvePublicList("ferran", "film-tv");
  assert.equal(oldSlug?.slug, "movies");
  assert.equal(oldSlug?.redirect, true);
  assert.equal(oldSlug?.token, token);
  const profile = await db.listPublicLists("ferran");
  assert.equal(profile?.lists.length, 1);
  assert.equal(profile?.lists[0].slug, "movies");
});
