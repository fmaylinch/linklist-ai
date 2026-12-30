import type { CheerioAPI } from "cheerio";
import {
  firstDate,
  imageUrl,
  scoreOf,
  tagsOf,
  type Metadata,
} from "./common.ts";

export function isFilmAffinity(url: URL) {
  return (
    /^(?:(?:www|m)\.)?filmaffinity\.com$/.test(url.hostname) &&
    /\/film\d+\.html$/.test(url.pathname)
  );
}

export function filmAffinity(
  $: CheerioAPI,
  url: URL,
  data: Metadata,
): Metadata {
  const scope = $('[itemtype$="/Movie"], [itemtype$="/TVSeries"]').first();
  const movie = scope.length ? scope : $("body");

  // Reviews below the synopsis have their own authors and ratings.
  const props = (name: string) =>
    movie
      .find('[itemprop="' + name + '"]')
      .map((_, el) => {
        const node = $(el);
        if (node.parents('[itemprop="review"]').length) return "";
        return (
          node.attr("content") ||
          node.attr("datetime") ||
          node.text()
        ).trim();
      })
      .get()
      .filter(Boolean);
  const poster = movie.find('img[itemprop="image"]').first();
  const year = props("datePublished")[0];
  const theatrical =
    year?.length === 4
      ? movie
          .find('a[href*="rdcat.php?id=new_th_"]')
          .map((_, el) => $(el).attr("href")?.split("#")[1])
          .get()
          .find((d) => d.startsWith(year + "-"))
      : undefined;
  const title = movie
    .find('h1 [itemprop="name"], h1[itemprop="name"]')
    .first()
    .text()
    .trim();
  return {
    title: title.slice(0, 256) || data.title,
    author: props("director").join(", ").slice(0, 180) || data.author,
    description: props("description")[0]?.slice(0, 4000) || data.description,
    date: firstDate(theatrical, data.date, year),
    score:
      scoreOf(props("ratingValue")[0] ?? $("#movie-rat-avg").text(), 10) ??
      data.score,
    image:
      imageUrl(poster.closest("a.lightbox").attr("href"), url.href) ||
      data.image ||
      imageUrl(poster.attr("src"), url.href),
    tags: tagsOf(
      scope.is('[itemtype$="/TVSeries"]') ? "tv" : "film",
      props("genre"),
      data.tags,
    ),
  };
}
