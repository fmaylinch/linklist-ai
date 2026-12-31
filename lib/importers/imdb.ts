import {
  display,
  firstDate,
  largerPoster,
  preferPoster,
  scoreOf,
  tagsOf,
  type Metadata,
} from "./common.ts";

export function imdbId(url: URL) {
  return /^(?:www\.|m\.)?imdb\.com$/.test(url.hostname)
    ? url.pathname.match(/^\/title\/(tt\d{7,10})(?:\/|$)/)?.[1]
    : undefined;
}

export async function enrichIMDb(
  id: string,
  details: Metadata | null,
  readJSON: (url: URL) => Promise<string>,
): Promise<Metadata> {
  const original =
    details?.title && (details.author || details.description) ? details : null;
  if (
    original?.author &&
    original.image &&
    original.date &&
    original.description &&
    original.score !== null
  )
    return original;

  for (const kind of ["movie", "series"]) {
    try {
      // Only the public title ID goes to Cinemeta, never the submitted URL.
      const endpoint = new URL(
        "https://v3-cinemeta.strem.io/meta/" + kind + "/" + id + ".json",
      );
      const body = await readJSON(endpoint);
      const { meta } = JSON.parse(body);
      if ((meta?.imdb_id ?? meta?.id) !== id || !display(meta.name)) continue;
      const date =
        original?.date ?? firstDate(meta.released, meta.year, meta.releaseInfo);
      const cinemetaPoster = largerPoster(meta.poster);
      return {
        title: original?.title || display(meta.name).slice(0, 256),
        author: original?.author || display(meta.director).slice(0, 180),
        image:
          preferPoster(original?.image || "", cinemetaPoster) ||
          original?.image ||
          cinemetaPoster,
        description:
          original?.description || display(meta.description).slice(0, 4000),
        tags: tagsOf(kind === "movie" ? "film" : "tv"),
        genres: tagsOf(original?.genres, meta.genres ?? meta.genre),
        score: original?.score ?? scoreOf(meta.imdbRating, 10),
        ...(date && { date }),
        source: "Cinemeta",
      };
    } catch {
      // A series may have no entry in the movie catalog.
    }
  }
  if (original) return original;
  throw Error("No matching IMDb title");
}
