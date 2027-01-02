# MayLinks

MayLinks is a personal library of movies, series, books, albums and links, with tags, filters and share links. Live at [https://may-links.vercel.app](https://may-links.vercel.app).

- Save items with several links, an optional date, tags, and who recommended them
- Import metadata from a URL, including dedicated movie and series importers
- Search with words, `.tag`, and `|` for OR
- Save tag-only filters and share them with a public link
- Public profiles at `/u/<username>` and readable lists at `/u/<username>/<slug>`
- Grid or list view, light or dark appearance, and offline browsing
- Personal API tokens for scripts

Stack: Next.js App Router, React, TypeScript, Tailwind, Radix Dialog, Motion, Better Auth, and Postgres. SQLite for local development.

## Local setup

Node.js 24. Run `npm ci` and `npm run dev`, then open [http://localhost:3000](http://localhost:3000). Local SQLite and a generated Better Auth secret live under `.local/`. For Postgres set `DATABASE_URL`, `BETTER_AUTH_SECRET`, and optionally `BETTER_AUTH_URL`.

## Tests

`npm test` · `npm run typecheck` · `npm run build` · `npx playwright install chromium` · `npm run e2e`

## Deploy

Vercel auto-deploys from `main`. Tests and the Next.js build run via [vercel.json](vercel.json). Production needs `DATABASE_URL` and `BETTER_AUTH_SECRET`; set `BETTER_AUTH_URL` for a custom domain.

## API

Mint a personal `ll_…` token in Settings and send `Authorization: Bearer ll_…`. Token management needs a browser session. Agent and import recipes: [AGENTS.md](AGENTS.md).

- `GET /api/library` — signed-in library, including `user.username` and shared filter `slug` and `shared`. The user object has no separate display name.
- `PUT` / `DELETE /api/items` — create, update, or delete an item
- `PUT` / `DELETE /api/tags` — create, update, or delete a tag
- `PUT /api/tags/order` — reorder tags
- `PUT` / `DELETE /api/filters` — create, update, or delete a saved filter
- `PUT /api/filters/order` — reorder saved filters
- `POST /api/import` — fetch metadata for a URL; does not save
- `GET /api/u/:username/:slug` — public shared filter
- `GET /api/username` — check whether a username is available
- `GET` / `POST` / `DELETE /api/tokens` — list, mint, or revoke tokens (session)
- `POST /api/account` — change username (session)

Usernames are unique, lowercase, 3–30 characters, and use letters, numbers, and single hyphens. Sign-up asks for a username. Shared lists get a slug from the tag query. Renaming a username or slug frees the old value; old `/u/…` URLs show the unavailable page.

## TODO

- Restrict registration or add email verification and password recovery
- Library export/import
- Tolerate removed Lucide tag icons
