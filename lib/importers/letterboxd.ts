import type { CheerioAPI } from "cheerio";
import {
  firstDate,
  imageUrl,
  preferPoster,
  scoreOf,
  tagsOf,
  type Metadata,
} from "./common.ts";

export function isLetterboxd(url: URL) {
  return (
    /^(?:www\.)?letterboxd\.com$/.test(url.hostname) &&
    /^\/film\/[^/]+\/?$/.test(url.pathname)
  );
}

// Fall back to the film header and summary if the JSON-LD is incomplete.
export function letterboxd($: CheerioAPI, data: Metadata): Metadata {
  const text = (selector: string) =>
    $(selector)
      .map((_, el) => $(el).text().trim())
      .get();
  const directors = text('.credits a[href^="/director/"]');
  const rating = $('meta[name="twitter:data2"]')
    .attr("content")
    ?.match(/^([\d.,]+) out of 5$/);
  // Prefer the portrait film-poster over the landscape og:image backdrop.
  const pagePoster = imageUrl(
    $(".film-poster img, .poster img, img.image").first().attr("src") ||
      $(".film-poster img, .poster img").first().attr("data-src"),
  );
  return {
    ...data,
    title: text("h1.primaryname")[0]?.slice(0, 256) || data.title,
    author:
      directors.join(", ").slice(0, 180) ||
      data.author ||
      $('meta[name="twitter:data1"]').attr("content")?.slice(0, 180) ||
      "",
    date: data.date ?? firstDate(text(".releasedate")[0]),
    image: preferPoster(data.image, pagePoster) || data.image || pagePoster,
    tags: tagsOf("film"),
    genres: tagsOf(data.genres, text('a[href^="/films/genre/"]')),
    score: data.score ?? scoreOf(rating?.[1], 5),
    description:
      data.description || text(".truncate p")[0]?.slice(0, 4000) || "",
  };
}
