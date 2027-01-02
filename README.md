# MayLinks

Save albums, movies, books and websites in a personal library. Each card can have multiple links, an optional date, and tags with colors and Lucide icons.

Live site: [may-links.vercel.app](https://may-links.vercel.app). The repository stays [fmaylinch/linklist-ai](https://github.com/fmaylinch/linklist-ai).

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Choose **Create account** to register with a name, email and password, or sign in to your existing private library. Use the avatar menu to sign out. **Explore demo** opens a separate browser-only library with six examples. Signing in leaves demo cards on that device. Public filter URLs open without a login.

Local development uses Node's built-in SQLite and a generated Better Auth secret under the ignored `.local/` directory. To use Neon, set both `DATABASE_URL` and `BETTER_AUTH_SECRET` in `.env.local`. Use a separate development branch. Keep `.neon` and `.env.local` out of Git. The existing `neon.ts` policy gives new non-default Neon branches a seven-day lifetime.

## Deploy automatically on pushes

1. [Import fmaylinch/linklist-ai in Vercel](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2Ffmaylinch%2Flinklist-ai) using the GitHub integration. Select the existing repository, project root and Next.js preset. Use Node.js 24 and keep `main` as the production branch.
2. Connect a persistent Neon Postgres database in Vercel Storage or set the Neon pooled connection string as the private production variable `DATABASE_URL`. Use a database role allowed to create tables and indexes. Use an isolated branch for previews.
3. In the Vercel project settings add a private `BETTER_AUTH_SECRET` generated once with `openssl rand -hex 32`. Keep it stable. Use separate secrets for previews. The auth origin defaults to the Vercel production domain or preview URL. Set `BETTER_AUTH_URL` to the canonical HTTPS origin when using a custom domain.
4. Deploy and verify account creation, import and sharing on the production URL. If variables were added after a build, redeploy it. Without the database and secret a Vercel deployment only offers guest mode.

The native Git integration triggers deployments. Each push to `main` runs the tests and Next.js build in [vercel.json](vercel.json). Failed builds leave the previous production deployment in place. Other branches use Vercel's normal preview settings. No GitHub deployment token is needed. Committing this configuration alone does not grant Vercel repository access.

## Using the library

- **Add link** reads Open Graph, JSON-LD and other page metadata. You can edit the results before saving. For an existing item, choose **Edit item** and **Fill missing details** to read its first link, keep populated fields and merge tags. If a site blocks previews or requires JavaScript, you can still enter details manually.
- **Movie imports** use dedicated FilmAffinity, Letterboxd and IMDb importers. Agents adding a film or series through the API should follow [Adding movies and series via the API](AGENTS.md#adding-movies-and-series-via-the-api). Imported titles drop a leading `The ` (any case) when more text follows, so `The Inventor: Out for Blood` becomes `Inventor: Out for Blood`. Directors appear in the author field. Imports always add a type tag (`film`, or `tv` for series) and only add genre tags that already exist in your library (matched case-insensitively after the same normalization as manual tags, e.g. `Sci-Fi` → `sci-fi`). Portrait posters are preferred over landscape backdrops (Letterboxd uses the JSON-LD poster; Cinemeta uses the larger metahub poster). When an IMDb title page is blocked or incomplete, Linklist sends the public title ID to Cinemeta and checks the ID in its response. The original link stays on the item. Import requires sign-in (session or API token) so matching uses your account tags; the browser-only demo skips import and stays manual.
- **Date** accepts a year, year and month, or full date (`2026`, `2026-10`, `2026-10-23`). Different sources can list a premiere or local release. The item view shows the date as a small muted line under the description, and hides it when there is no date. Edit an item to change its date; the date field sits directly under the description. **Recommended by** is optional plain text for who suggested the item (names separated by spaces, up to 180 characters). The item view shows a small muted line `Recommended by …` near the date, and hides it when empty. Cards do not show it. Sort by **Newest date**, **Title**, **Recently added**, or **Shuffle**. Choosing the active sort again reverses it: Title Z to A, oldest date first, or oldest added first. Choosing it once more restores the default direction. A small arrow on the sort button and the active menu option shows that direction. Picking a different sort uses its default direction. Shuffle randomizes the currently filtered items in the browser and keeps that order while you filter or scroll, until you pick Shuffle again or another sort. Sort and direction are not saved and are not part of the query. Search with a term like `2026-10 .film`. The date you added an item stays separate.
- **Filter** with terms such as `soft cult .music .cd`. Each plain term must occur in the title, author, description, date, added day, or a recommended name stored as `r:<name>` (so `David Max` matches `r:david`). Dot terms match exact tags; a plain word does not match a tag name. Terms in a group are combined with AND. Separate alternatives with `|` or a standalone `or` / `OR` / `Or`; AND binds tighter, so `.film .animation or .tv` means film-and-animation, or tv. `or` inside another word (`Orwell`, `door`, `.horror`) stays a normal term. Empty groups such as `.film |` are ignored. Press `/` to focus the field. The search placeholder is `e.g. word or .tag`. Under the search box, saved-filter chips appear when the field is not focused and the query is empty or matches a saved filter (case, extra spaces, and `or`/`|` are normalized the same way). Tap a saved-filter chip to apply it; tap the active chip again to clear. Focusing the field, or typing a query that matches no saved filter, shows the tag chips instead. If you have no saved filters, the tag chips always show. On a public share, only tag chips appear. Tag chips list every tag (on a public share, every tag on the shared items). Tap a tag to toggle it in the last group. Long-press a tag chip to add it as a new OR group, for example `.film` then long-press `tv` for `.film | .tv`. Long-press again to remove that group. A chip is highlighted when its tag appears in any OR group. Unselected chips with no matches for the current query stay visible and dimmed. Chip order stays the same as the tag list. Saved-filter chips follow the saved-filter order. Both chip rows scroll sideways and hide when you scroll the page; only the search field stays sticky. Drag the grip on a sidebar tag or saved filter to change that order. New tags and filters go at the end. Edit tags and saved filters from the sidebar, including the optional icon and color.
- **Tag icons** start with 28 shortcuts. Browse the full Lucide catalog with the arrows or search by name or common terms like `movie`, `travel` and `food`. Pick an icon and color, then save. **Use name only** clears the icon. Icons load in small groups on demand, so new ones require a connection the first time.
- **Delete tag** in the tag editor shows how many items and saved filters use the tag. Confirming removes the tag everywhere and keeps all items. Filters with no terms left are deleted. Other affected filters keep their remaining terms and become private. Review them before sharing again.
- **Version 0.1.0** removes Favorites. Old favorites-only filters keep their search terms and become private. You can use a custom tag with the heart icon to mark items yourself.
- **Save filter** stores a tag-only query (`.tag` terms plus `|` or `or`). Word searches work in the live filter box but cannot be saved. A saved filter can have the same optional Lucide icon and color as a tag. A public link exposes the current and future matches, including their descriptions and URLs. To revoke access, edit the filter, turn off Public link and save. Re-enabling creates a new URL. Visitors never receive the rest of the library. The share API applies the tag groups in SQL and returns only matching items. On the public page, visitors can refine those items locally with the same search syntax, including words and `|`.
- **Appearance** in the account menu switches between system, light and dark. **Grid view** and **List view** switch the card layout; the choice is saved in this browser and restored on the next visit, including the demo and public shares. Open a card and use Back, Escape or a downward swipe on its artwork to return. Long-press a card to open its first link. Tap the item artwork to view the cover full screen. The shared transition uses browser View Transitions when available and respects reduced motion.
- **Name** in Settings lets a signed-in user change the display name shown in the avatar initials and on public share previews. The name is trimmed and must be 1–60 characters. Email stays unchanged.
- **API tokens** in Settings let signed-in users mint a personal `ll_…` bearer token for scripts. The secret is shown once; revoke any token from the same list.
- **Offline browsing** is available after a production build on localhost or HTTPS. The service worker caches the app shell and sample artwork. Dexie stores the last signed-in library in IndexedDB until logout. Sign out on shared devices. Private edits, imports and public views require a network connection. Remote cover images may be unavailable offline. On supported devices you can install the app and share a link to it from another app.

## Implementation and checks

Next.js App Router, React, TypeScript, Tailwind, Radix Dialog, Motion, Better Auth and Postgres. Better Auth handles email and password accounts. Registration is open. Email verification and password recovery are not configured. Library data lives in relational tables (`linklist_items`, `linklist_tags`, `linklist_filters`, `linklist_api_tokens`). Each item stores its links as a JSON array and its tags as an array of tag ids (`text[]` plus a GIN index on Postgres for `@>` / `&&`; JSON text on SQLite). Item `added` is a millisecond timestamp stored as `BIGINT` (Postgres alters existing integer columns on startup). A maintained `search` column holds lowercased, accent-stripped title, author, description, date, added day, and `r:<name>` tokens from `recommended` (tag names, link names and URLs are not searched). Items store optional `recommended` text (`TEXT NOT NULL DEFAULT ''`; startup adds the column if missing). Startup recomputes that column from the current items and leaves the other columns unchanged; Postgres enables `pg_trgm` and indexes `search` with `GIN (search gin_trgm_ops)` for future `ILIKE` queries (SQLite has no search index). The tags table keeps name, color, Lucide icon and `position` with `UNIQUE(owner_id, name)`. Filters also store `position` and optional `icon` and `color`. Startup adds those columns if missing and backfills the current order. `PUT /api/filters` accepts and returns `icon` and `color`. Personal API tokens (`ll_…`) are stored as SHA-256 hashes in `linklist_api_tokens`. Indexes otherwise: `items (owner_id, added)`, `filters (owner_id)`, unique filter `token`, and unique `token_hash`. Saves are per item, tag or filter with last-write-wins concurrency and session or bearer-token owner checks on every write; tag ids on an item must belong to that owner, and deleting a tag strips its id from the owner's items in the same transaction. Auth and library tables are initialized on first use. The browser still filters the downloaded library locally (AND within a group, OR across `|` or standalone `or` groups). Saved filters are stored as typed and must be tag-only; `PUT /api/filters` returns 400 for queries that contain words. Public shares look up `linklist_filters.token` (unique) and the server applies tag-only groups in SQL (`tag_ids @>` per group, GIN). Word queries, empty queries and pipe-only queries return no shared items.

## Personal API tokens

In **Settings**, signed-in users can generate a named API token. The full value is shown once; only a hash is stored. Send it as `Authorization: Bearer ll_…` to `GET /api/library` and to create/update/delete on `/api/items`, `/api/tags`, `/api/filters`, `PUT /api/tags/order`, `PUT /api/filters/order`, and `POST /api/import`. Managing tokens (`/api/tokens`) requires a browser session, not a bearer token. To add a film or series, follow [Adding movies and series via the API](AGENTS.md#adding-movies-and-series-via-the-api).

```sh
# List the library
curl -sS -H "Authorization: Bearer $TOKEN" "$ORIGIN/api/library"

# Create a tag
curl -sS -X PUT "$ORIGIN/api/tags" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"film","icon":"Film","color":"#ff7b71"}'

# Rename a tag (optional previous name)
curl -sS -X PUT "$ORIGIN/api/tags" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"cinema","icon":"Film","color":"#ff7b71","old":"film"}'

# Delete a tag
curl -sS -X DELETE "$ORIGIN/api/tags" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"cinema"}'

# Reorder tags and saved filters
curl -sS -X PUT "$ORIGIN/api/tags/order" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"names":["film","music","cd"]}'
curl -sS -X PUT "$ORIGIN/api/filters/order" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"ids":["'"$FILTER_ID"'"]}'

# Create or update a saved filter
curl -sS -X PUT "$ORIGIN/api/filters" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id":"'"$FILTER_ID"'","name":"Movie night","query":".film","token":null,"icon":"Film","color":"#ff786c"}'

# Create an item with links and tags
curl -sS -X PUT "$ORIGIN/api/items" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id":"'"$(uuidgen | tr A-Z a-z)"'","title":"Wildwood","author":"Travis Knight","description":"","image":"","date":"2026","tags":["film"],"added":'"$(date +%s000)"',"links":[{"name":"IMDb","url":"https://www.imdb.com/title/tt2056785/"}]}'

# Update the same item (same id)
curl -sS -X PUT "$ORIGIN/api/items" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id":"…","title":"Wildwood (edit)","author":"Travis Knight","description":"","image":"","tags":["film"],"added":'"$(date +%s000)"',"links":[{"name":"IMDb","url":"https://www.imdb.com/title/tt2056785/"}]}'

# Delete an item
curl -sS -X DELETE "$ORIGIN/api/items" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id":"…"}'
```

```sh
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run e2e
```

Playwright starts a production server on port 3100 using a separate test database. Set `CHROMIUM_PATH` for system Chromium. For Playwright against Postgres set `LINKLIST_TEST_DB` to a disposable database and supply a test `BETTER_AUTH_SECRET`. For store unit tests against Postgres set `TEST_DATABASE_URL` to a disposable connection string (the suite recreates Linklist tables). Set `LIVE_IMPORT=1` for an additional example.com request. Set `LIVE_MOVIES=1` to check the three Wildwood links against the signed-in import API. The importer validates DNS results and pins connections by default. Only enable `LINKLIST_TRUST_PROXY=1` for a trusted egress proxy that independently blocks private destinations. Leave it unset on Vercel.

## TODO

Planned improvements, not yet implemented:

- **Restrict registration or add email verification and password recovery.** Account creation is open to anyone. Better Auth email/password is enabled without verification or reset flows.
- **Library export/import.** Let users download their library as JSON and restore it, including moving a demo library into an account. Today there is no backup besides Neon point-in-time restore.
- **Tolerate removed Lucide tag icons.** Saved icons are validated against the current Lucide catalog when the library loads. If an icon a user saved is later removed, `librarySchema` rejects the document and the library will not load. Fall back to a default icon instead.
- **Prune old service worker caches.** The shell worker uses a fixed `linklist-shell-v1` cache and never deletes stale entries, so hashed static assets accumulate across deployments.
