import * as cheerio from "cheerio";
import {
  display,
  firstDate,
  imageUrl,
  preferPoster,
  scoreOf,
  tagsOf,
  type Metadata,
} from "./importers/common.ts";
import { filmAffinity, isFilmAffinity } from "./importers/filmaffinity.ts";
import { letterboxd, isLetterboxd } from "./importers/letterboxd.ts";
import { enrichIMDb, imdbId } from "./importers/imdb.ts";
import { readPage } from "./importers/http.ts";
export { publicIP } from "./importers/http.ts";
export { scoreOf } from "./importers/common.ts";

export function extract(html: string, url: string) {
  const page = new URL(url);
  const affinity = isFilmAffinity(page);
  const letter = isLetterboxd(page);
  const scale = letter ? 5 : affinity || imdbId(page) ? 10 : undefined;
  const $ = cheerio.load(html);
  const meta = (...names: string[]) =>
    names
      .flatMap((n) =>
        $(
          'meta[property="' +
            n +
            '"],meta[name="' +
            n +
            '"],meta[itemprop="' +
            n +
            '"]',
        )
          .map((_, el) => $(el).attr("content")?.trim() || "")
          .get(),
      )
      .filter(Boolean);
  const nodes = $('script[type="application/ld+json"]')
    .toArray()
    .flatMap((el) => {
      try {
        // Letterboxd wraps JSON-LD in commented CDATA delimiters.
        const parsed = JSON.parse(
          $(el)
            .text()
            .replace(/^\s*\/\*\s*<!\[CDATA\[\s*\*\//, "")
            .replace(/\/\*\s*\]\]>\s*\*\/\s*$/, ""),
        );
        return [parsed]
          .flat()
          .flatMap((n) => [
            n?.mainEntity,
            n,
            ...(Array.isArray(n?.["@graph"]) ? n["@graph"] : []),
          ]);
      } catch {
        return [];
      }
    })
    .filter((n) => n && typeof n === "object");
  const item =
    nodes.find((n) =>
      ["Movie", "TVSeries", "TVEpisode"].includes(n["@type"]),
    ) ||
    nodes.find(
      (n) =>
        n.aggregateRating ||
        n.author ||
        n.byArtist ||
        n.director ||
        n.reviewRating,
    ) ||
    nodes.find((n) => n.headline || n.name) ||
    {};
  const rating = item.aggregateRating || item.reviewRating || {};
  const isMovie = item["@type"] === "Movie";
  const date = firstDate(
    item.releaseDate,
    item.datePublished,
    ...meta(
      "video:release_date",
      "og:release_date",
      "music:release_date",
      "book:release_date",
      "article:published_time",
      "datePublished",
      "date",
    ),
    item.dateCreated,
  );
  const type = meta("og:type")[0]?.split(".")[0];
  const types: Record<string, string> = {
    MusicAlbum: "music",
    MusicRecording: "music",
    Movie: "film",
    TVSeries: "tv",
    TVEpisode: "tv",
    Book: "books",
    video: "film",
    music: "music",
    book: "books",
    Article: "article",
  };
  const tags = tagsOf(types[item["@type"]], types[type]);
  const genres = tagsOf(
    item.genre,
    ...meta("article:tag", "music:genre", "video:genre"),
    ...(isMovie || scale ? [] : [...meta("keywords"), item.keywords]),
  );
  const pic = Array.isArray(item.image) ? item.image[0] : item.image;
  const jsonImage = imageUrl(pic?.url || pic?.contentUrl || pic, url);
  const socialImage = imageUrl(
    meta("og:image", "twitter:image", "twitter:image:src")[0],
    url,
  );
  // Film pages often put a landscape backdrop in og:image; prefer JSON-LD posters.
  const image =
    isMovie || letter || affinity
      ? preferPoster(jsonImage, socialImage) || jsonImage || socialImage
      : socialImage || jsonImage;
  const data: Metadata = {
    title: (
      (isMovie && display(item.name)) ||
      meta("og:title", "twitter:title")[0] ||
      display(item.headline) ||
      display(item.name) ||
      $("title").first().text().trim() ||
      $("h1").first().text().trim()
    ).slice(0, 256),
    author: (
      display(item.director) ||
      display(item.byArtist || item.author || item.creator) ||
      meta(
        "author",
        "article:author",
        "music:musician",
        "twitter:creator",
      )[0] ||
      ""
    ).slice(0, 180),
    description: (
      (isMovie && display(item.description)) ||
      meta("og:description", "description", "twitter:description")[0] ||
      display(item.description)
    ).slice(0, 4000),
    score: scoreOf(
      rating.ratingValue ?? meta("ratingValue", "rating", "og:rating")[0],
      rating.bestRating ?? meta("bestRating", "og:rating:scale")[0] ?? scale,
      // On movie sites the lowest selectable star is still worth points.
      scale ? 0 : (rating.worstRating ?? 0),
    ),
    ...(date && { date }),
    image,
    tags,
    ...(genres.length ? { genres } : {}),
  };

  if (affinity) return filmAffinity($, page, data);
  if (letter) return letterboxd($, data);
  return data;
}

export { finalizeImport } from "./importers/common.ts";

export async function scrape(input: string, read = readPage) {
  const url = new URL(input);
  if (
    !/^https?:$/.test(url.protocol) ||
    url.port ||
    url.username ||
    url.password
  )
    throw Error("Invalid URL");
  const signal = AbortSignal.timeout(10000);
  const id = imdbId(url);
  // Skip the mobile redirects and keep the original link in the user's library.
  if (isFilmAffinity(url) || id)
    url.hostname = "www." + url.hostname.replace(/^(www|m)\./, "");
  const load = async (timeout: AbortSignal) => {
    const page = await read(url, timeout);
    return extract(page.body, page.url);
  };
  if (!id) return load(signal);

  // Reserve time for the exact-ID fallback if IMDb refuses the preview.
  const details = await load(AbortSignal.timeout(4000)).catch(() => null);
  return enrichIMDb(id, details, async (endpoint) => {
    signal.throwIfAborted();
    return (await read(endpoint, signal, true)).body;
  });
}
