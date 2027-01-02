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
  assert.equal(profileTitle("ferran"), "@ferran · MayLinks");
  assert.equal(
    profileDescription("ferran", 2),
    "ferran's public lists on MayLinks · 2 lists",
  );
});

test("renamed usernames and slugs are freed and old public URLs miss", async () => {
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
    VALUES
      ('owner', 'Ferran', 'ferran@example.com'),
      ('other', 'Other', 'other@example.com');
  `);
  await ensureHandles(local, null);
  const db = createStore(local, null);
  assert.equal(await db.ensureUsername("owner"), "ferran");
  const id = "11111111-1111-4111-8111-111111111111";
  const saved = await db.upsertFilter("owner", {
    id,
    name: "Watch",
    query: ".film | .tv",
    shared: true,
  });
  assert.equal(saved?.slug, "film-tv");
  await db.setUsername("owner", "ferran-m");
  assert.equal(
    local.prepare("SELECT name, username FROM linklist_user WHERE id=?").get("owner")
      .name,
    "ferran-m",
  );
  assert.equal(await db.resolveUsername("ferran"), null);
  assert.equal((await db.resolveUsername("ferran-m"))?.username, "ferran-m");
  assert.equal(await db.usernameAvailable("ferran", "other"), true);
  await db.setUsername("other", "ferran");
  assert.equal((await db.resolveUsername("ferran"))?.id, "other");
  const again = await db.upsertFilter("owner", {
    id,
    name: "Watch",
    query: ".film | .tv",
    shared: true,
    slug: "movies",
  });
  assert.equal(again?.slug, "movies");
  assert.equal(await db.resolvePublicList("ferran-m", "film-tv"), null);
  assert.equal((await db.resolvePublicList("ferran-m", "movies"))?.slug, "movies");
  const reused = await db.upsertFilter("owner", {
    id: "33333333-3333-4333-8333-333333333333",
    name: "Also",
    query: ".tv",
    shared: true,
    slug: "film-tv",
  });
  assert.equal(reused?.slug, "film-tv");
  const profile = await db.listPublicLists("ferran-m");
  assert.equal(profile?.lists.length, 2);
  assert.equal(profile?.lists[0].slug, "movies");
});
