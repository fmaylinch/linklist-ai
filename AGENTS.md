# Linklist release versions

Bump the app version with every change shipped to users, including small fixes and visual tweaks. Use a patch bump by default. Use a minor bump for new features or a major bump for a breaking release.

Run `npm version patch --no-git-tag-version` (or substitute `minor` or `major`) before testing. Commit both `package.json` and `package-lock.json` with the change. The Linklist title reads the version from `package.json`.

## Adding movies and series via the API

Use this recipe when Ferran asks to add a film or series. Anchor every source to one IMDb ID, fill the item from TMDB, then save it with the user's API token.

1. Identify the title by its IMDb ID (`tt` plus digits), from a given link or by search. That ID is the key for TMDB, IMDb, Letterboxd, and FilmAffinity.
2. Read the library first so tags and any existing item are known:
   ```sh
   curl -sS -H "Authorization: Bearer $TOKEN" "$ORIGIN/api/library"
   ```
   `GET /api/library` returns `{ user, library: { items, tags, filters } }`. `user` includes `username` and no separate display name. A shared filter includes `slug` and `shared`. The public list is `/u/<username>/<slug>`, and `GET /api/u/<username>/<slug>` returns the same public items. A signed-in request needs `Authorization: Bearer ll_…`.
3. Fetch TMDB API v3. Pass the key as `?api_key=$TMDB_API_TOKEN`. A Bearer header does not work.
   - `GET https://api.themoviedb.org/3/find/{imdb_id}?external_source=imdb_id&api_key=$TMDB_API_TOKEN`
   - Films: `GET https://api.themoviedb.org/3/movie/{id}?append_to_response=credits,external_ids&api_key=$TMDB_API_TOKEN`
   - Series: `GET https://api.themoviedb.org/3/tv/{id}?append_to_response=credits,external_ids&api_key=$TMDB_API_TOKEN`
   - Prefer English (`language=en-US`) for title and overview.
4. Map the fields:
   - **title:** English title, with a leading `The ` stripped when more text follows (`The Inventor: Out for Blood` → `Inventor: Out for Blood`). Max 256 characters.
   - **author:** director names from `credits.crew` (`job` = `Director`) for films; `created_by` names for series. If TMDB has none, keep any existing or manual value. Max 180 characters.
   - **date:** full `release_date` (films) or `first_air_date` (series), `YYYY-MM-DD`. TMDB uses the main theatrical or first-air date, not a festival premiere.
   - **description:** short English synopsis, 1–2 sentences. Max 4000 characters.
   - **recommended:** optional. Who recommended the item, names separated by spaces. Max 180 characters. Omit it or send `""` when unknown.
   - **image:** `https://image.tmdb.org/t/p/original{poster_path}` when `poster_path` is present; otherwise `""`.
   - **tags:** `film` or `tv`, plus genre tags that already exist in the library (for example `animation`). Match existing names. Never create a new tag. `PUT /api/items` will create a missing tag name, so only send tags already in `library.tags`.
5. Build links in this order. Each link is `{ "name", "url" }`. An item needs 1–20 links.
   - Films: Letterboxd, IMDb, FilmAffinity, TMDB.
   - Series: IMDb, FilmAffinity, TMDB.
   - IMDb: `https://www.imdb.com/title/{imdb_id}/`
   - FilmAffinity: `https://m.filmaffinity.com/uk/filmNNN.html`
   - TMDB where-to-watch for Spain (JustWatch): `https://www.themoviedb.org/movie/<id>/watch?locale=ES` or `https://www.themoviedb.org/tv/<id>/watch?locale=ES`
   - Check that a Letterboxd slug is the right year, for example `titanic-1997`.
6. Save with `PUT /api/items`. Send `Content-Type: application/json` and `Authorization: Bearer $TOKEN`. The body is the item object, not a wrapper:
   ```json
   {
     "id": "lowercase-uuid-or-other-id",
     "title": "Inventor: Out for Blood",
     "author": "Director Name",
     "description": "Short English synopsis.",
     "image": "https://image.tmdb.org/t/p/original/poster.jpg",
     "date": "2023-10-13",
     "recommended": "",
     "tags": ["film"],
     "added": 1798706812988,
     "links": [
       { "name": "Letterboxd", "url": "https://letterboxd.com/film/example/" },
       { "name": "IMDb", "url": "https://www.imdb.com/title/tt1234567/" },
       { "name": "FilmAffinity", "url": "https://m.filmaffinity.com/uk/film123456.html" },
       { "name": "TMDB", "url": "https://www.themoviedb.org/movie/123/watch?locale=ES" }
     ]
   }
   ```
   `id` is 1–64 characters. `added` is a millisecond timestamp. Reuse the existing item `id` and `added` when updating. A successful save returns `{ "ok": true }`.
7. Verify every link returns HTTP 200. IMDb often blocks curl; that is OK. Then read the item back with `GET /api/library` and confirm title, author, date, recommended, image, tags, and links.
8. Never commit tokens or keys. Keep `$TOKEN` and `$TMDB_API_TOKEN` in the environment.

`POST /api/import` remains a quick fallback for manual adds. It needs the same bearer token and `{ "url": "https://…" }`, and it returns metadata only; it does not save the item. The in-app importer is documented in the README.
