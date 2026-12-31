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

type CinemetaMeta = {
  id?: string;
  imdb_id?: string;
  name?: unknown;
  type?: string;
  poster?: unknown;
  director?: unknown;
  description?: unknown;
  genres?: unknown;
  genre?: unknown;
  imdbRating?: unknown;
  released?: unknown;
  year?: unknown;
  releaseInfo?: unknown;
};

type Candidate = { kind: "movie" | "series"; meta: CinemetaMeta };

function titleKey(name: unknown) {
  return display(name)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Loose title agreement so "The Rehearsal" matches itself across catalogs. */
export function titlesAgree(a: unknown, b: unknown) {
  const x = titleKey(a),
    y = titleKey(b);
  if (!x || !y) return false;
  return x === y || x.includes(y) || y.includes(x);
}

function hasPoster(meta: CinemetaMeta) {
  return Boolean(largerPoster(meta.poster));
}

function hasRelease(meta: CinemetaMeta) {
  return Boolean(
    firstDate(meta.released, meta.year, meta.releaseInfo) ||
    (typeof meta.releaseInfo === "string" && meta.releaseInfo.trim()) ||
    (typeof meta.year === "string" && meta.year.trim()),
  );
}

/** Higher is better: poster and release info matter most for picking a kind. */
export function cinemetaScore(meta: CinemetaMeta) {
  let score = 0;
  if (display(meta.name)) score += 1;
  if (hasPoster(meta)) score += 3;
  if (hasRelease(meta)) score += 2;
  if (display(meta.director)) score += 1;
  if (display(meta.description)) score += 1;
  if (meta.imdbRating != null && String(meta.imdbRating).trim()) score += 1;
  return score;
}

/**
 * Choose movie vs series Cinemeta records. Cinemeta often returns a movie-shaped
 * stub (or a wrong title) for series IDs; prefer a series record with poster and
 * release info, and reject a movie whose title disagrees with the series/page.
 */
export function pickCinemeta(
  movie: CinemetaMeta | null,
  series: CinemetaMeta | null,
  original: Metadata | null,
): Candidate | null {
  const want = original?.title;
  const hintTv = original?.tags?.includes("tv");
  const hintFilm = original?.tags?.includes("film") && !hintTv;

  let movieOk = movie;
  let seriesOk = series;

  if (want) {
    if (movieOk && !titlesAgree(movieOk.name, want)) movieOk = null;
    if (seriesOk && !titlesAgree(seriesOk.name, want)) seriesOk = null;
  }

  // Same IMDb id, different titles → the movie catalog mapped the wrong film.
  if (movieOk && seriesOk && !titlesAgree(movieOk.name, seriesOk.name)) {
    movieOk = null;
  }

  if (hintTv && seriesOk) return { kind: "series", meta: seriesOk };
  if (hintFilm && movieOk) return { kind: "movie", meta: movieOk };

  if (
    seriesOk &&
    hasPoster(seriesOk) &&
    hasRelease(seriesOk) &&
    (!movieOk ||
      !hasPoster(movieOk) ||
      cinemetaScore(seriesOk) >= cinemetaScore(movieOk))
  )
    return { kind: "series", meta: seriesOk };

  if (movieOk && seriesOk)
    return cinemetaScore(seriesOk) > cinemetaScore(movieOk)
      ? { kind: "series", meta: seriesOk }
      : { kind: "movie", meta: movieOk };

  if (movieOk) return { kind: "movie", meta: movieOk };
  if (seriesOk) return { kind: "series", meta: seriesOk };
  return null;
}

async function loadCinemeta(
  kind: "movie" | "series",
  id: string,
  readJSON: (url: URL) => Promise<string>,
): Promise<CinemetaMeta | null> {
  try {
    // Only the public title ID goes to Cinemeta, never the submitted URL.
    const endpoint = new URL(
      "https://v3-cinemeta.strem.io/meta/" + kind + "/" + id + ".json",
    );
    const body = await readJSON(endpoint);
    const { meta } = JSON.parse(body) as { meta?: CinemetaMeta };
    if (!meta || (meta.imdb_id ?? meta.id) !== id || !display(meta.name))
      return null;
    return meta;
  } catch {
    return null;
  }
}

function fromCinemeta(
  { kind, meta }: Candidate,
  original: Metadata | null,
): Metadata {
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

  const [movie, series] = await Promise.all([
    loadCinemeta("movie", id, readJSON),
    loadCinemeta("series", id, readJSON),
  ]);
  const picked = pickCinemeta(movie, series, original);
  if (picked) return fromCinemeta(picked, original);
  if (original) return original;
  throw Error("No matching IMDb title");
}
