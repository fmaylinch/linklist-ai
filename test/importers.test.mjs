import test from "node:test";
import assert from "node:assert/strict";
import { extract, finalizeImport, scrape } from "../lib/import.ts";
import { itemDate, librarySchema, match, shared } from "../lib/model.ts";
import { sample } from "../lib/demo.ts";
import {
  largerPoster,
  preferPoster,
  stripLeadingThe,
} from "../lib/importers/common.ts";

const fa = "https://m.filmaffinity.com/uk/film119235.html";
const lb = "https://letterboxd.com/film/wildwood-2026/";
const imdb = "https://m.imdb.com/title/tt2056785/";
const lbBackdrop =
  "https://a.ltrbxd.com/resized/sm/upload/kz/x8/8m/qv/wildwood-1200-1200-675-675-crop-000000.jpg";
const lbPoster =
  "https://a.ltrbxd.com/resized/film-poster/7/0/9/4/6/0/709460-wildwood-2026-0-600-0-900-crop.jpg";

test("FilmAffinity follows the desktop format, using the synopsis and film credits instead of reviews", async () => {
  const film = await scrape(fa, async (url) => {
    assert.equal(url.href, "https://www.filmaffinity.com/uk/film119235.html");
    return {
      url: url.href,
      body: `
    <meta property="og:title" content="Wildwood (2026)">
    <meta property="og:image" content="https://example.com/backdrop-wide.jpg">
    <meta name="description" content="Genre: Animation | Synopsis: Short...">
    <div itemscope itemtype="http://schema.org/Movie">
    <h1><span itemprop="name">Wildwood</span></h1>
    <a class="lightbox" href="/poster.jpg"><img itemprop="image" src="/small.jpg"></a>
    <span itemprop="director"><a><span itemprop="name">Travis Knight</span></a></span>
    <dd itemprop="datePublished">2026</dd>
    <a href="/uk/rdcat.php?id=new_th_us#2026-10-23">In theaters</a>
    <dd itemprop="description">Full synopsis.</dd>
    <span itemprop="genre"><a>Animation</a></span><span itemprop="genre">Fantasy</span>
    <div itemprop="review"><span itemprop="ratingValue">1</span></div>
    <div itemprop="ratingValue" content="7,9">7,9</div>
    </div>`,
    };
  });
  assert.deepEqual(film, {
    title: "Wildwood",
    author: "Travis Knight",
    date: "2026-10-23",
    image: "https://www.filmaffinity.com/poster.jpg",
    description: "Full synopsis.",
    tags: ["film"],
    genres: ["animation", "fantasy"],
  });
});

test("Letterboxd prefers the JSON-LD portrait poster over the og:image backdrop", () => {
  const film = extract(
    `<meta property="og:title" content="Wildwood (2026)">
  <meta property="og:image" content="${lbBackdrop}">
  <script type="application/ld+json">{"@type":"Review","author":"A critic"}</script>
  <script type="application/ld+json">
  /* <![CDATA[ */
  {"@type":"Movie","name":"Wildwood","director":[{"name":"Travis Knight"}],"genre":["Animation","Adventure"],"image":"${lbPoster}","dateCreated":"2026-10-11","aggregateRating":{"ratingValue":4.34,"worstRating":0.5,"bestRating":5}}
  /* ]]> */
  </script>`,
    lb,
  );
  assert.equal(film.author, "Travis Knight");
  assert.equal(film.title, "Wildwood");
  assert.equal(film.date, "2026-10-11");
  assert.equal(film.image, lbPoster);
  assert.deepEqual(film.tags, ["film"]);
  assert.deepEqual(film.genres, ["animation", "adventure"]);
});

test("Letterboxd handles missing structured data and no ratings", () => {
  const film = extract(
    `<h1 class="primaryname">Wildwood</h1>
  <span class="releasedate">2026</span><p class="credits"><a href="/director/a/">A</a><a href="/director/b/">B</a></p>
  <a href="/films/genre/animation/">Animation</a>`,
    lb,
  );
  assert.equal(film.author, "A, B");
  assert.equal(film.date, "2026");
  assert.deepEqual(film.tags, ["film"]);
  assert.deepEqual(film.genres, ["animation"]);
});

test("finalizeImport keeps type tags and only library-matching genres", () => {
  const film = {
    title: "Wildwood",
    author: "Travis Knight",
    description: "",
    image: lbPoster,
    tags: ["film"],
    genres: ["animation", "adventure", "sci-fi"],
  };
  assert.deepEqual(finalizeImport(film, ["Animation", "drama"]).tags, [
    "film",
    "Animation",
  ]);
  assert.equal("genres" in finalizeImport(film, ["animation"]), false);
  assert.deepEqual(finalizeImport(film, []).tags, ["film"]);
  assert.deepEqual(finalizeImport(film, ["sci-fi"]).tags, ["film", "sci-fi"]);
});

test("stripLeadingThe drops only a leading The when more text follows", () => {
  assert.equal(
    stripLeadingThe("The Inventor: Out for Blood"),
    "Inventor: Out for Blood",
  );
  assert.equal(stripLeadingThe("the matrix"), "matrix");
  assert.equal(stripLeadingThe("THE Godfather"), "Godfather");
  assert.equal(stripLeadingThe("Theatre"), "Theatre");
  assert.equal(stripLeadingThe("The"), "The");
  assert.equal(stripLeadingThe("Not The End"), "Not The End");
});

test("importers strip a leading The from titles", async () => {
  const generic = extract(
    '<meta property="og:title" content="The Example Domain">',
    "https://example.org",
  );
  assert.equal(generic.title, "Example Domain");
  const letter = extract(
    `<h1 class="primaryname">The Wildwood</h1>
  <span class="releasedate">2026</span>`,
    lb,
  );
  assert.equal(letter.title, "Wildwood");
  const affinity = await scrape(fa, async (url) => ({
    url: url.href,
    body: `<div itemscope itemtype="http://schema.org/Movie">
    <h1><span itemprop="name">The Wildwood</span></h1>
    <span itemprop="director"><a><span itemprop="name">Travis Knight</span></a></span>
    <dd itemprop="description">Full synopsis.</dd>
    </div>`,
  }));
  assert.equal(affinity.title, "Wildwood");
  const film = await scrape(imdb, async (url, _, json) => ({
    url: url.href,
    body: json
      ? JSON.stringify({
          meta: {
            imdb_id: "tt2056785",
            name: "The Wildwood",
            director: ["Travis Knight"],
            poster: "https://images.metahub.space/poster/small/tt2056785/img",
            description: "Synopsis.",
          },
        })
      : "<title>Robot check</title>",
  }));
  assert.equal(film.title, "Wildwood");
});

test("preferPoster and largerPoster pick portrait artwork", () => {
  assert.equal(preferPoster(lbBackdrop, lbPoster), lbPoster);
  assert.equal(
    largerPoster("https://images.metahub.space/poster/small/tt2056785/img"),
    "https://images.metahub.space/poster/medium/tt2056785/img",
  );
});

test("blocked IMDb requests use only the exact title ID for the Cinemeta fallback", async () => {
  const requests = [];
  const film = await scrape(
    imdb + "?ref_=private",
    async (url, signal, json) => {
      requests.push(url.href);
      if (!json) throw Error("403");
      return {
        url: url.href,
        body: JSON.stringify({
          meta: {
            imdb_id: "tt2056785",
            name: "Wildwood",
            director: ["Travis Knight"],
            poster: "https://images.metahub.space/poster/small/tt2056785/img",
            description: "Synopsis.",
            genres: ["Fantasy"],
            imdbRating: "4.3",
            released: "2026-10-23T00:00:00.000Z",
          },
        }),
      };
    },
  );
  assert.deepEqual(requests, [
    "https://www.imdb.com/title/tt2056785/?ref_=private",
    "https://v3-cinemeta.strem.io/meta/movie/tt2056785.json",
  ]);
  assert.deepEqual(film, {
    title: "Wildwood",
    description: "Synopsis.",
    author: "Travis Knight",
    image: "https://images.metahub.space/poster/medium/tt2056785/img",
    date: "2026-10-23",
    tags: ["film"],
    genres: ["fantasy"],
    source: "Cinemeta",
  });
  assert.deepEqual(finalizeImport(film, ["fantasy", "film"]).tags, [
    "film",
    "fantasy",
  ]);
});

test("IMDb skips the fallback for complete metadata, and rejects mismatched IDs or unrelated hosts", async () => {
  const film = await scrape(imdb, async (url) => ({
    url: url.href,
    body: `<script type="application/ld+json">{"@type":"Movie","name":"Wildwood","director":{"name":"Travis Knight"},"datePublished":"2026","image":"/cover.jpg","description":"Woods","genre":["Animation"],"aggregateRating":{"ratingValue":4.1}}</script>`,
  }));
  assert.equal(film.image, "https://www.imdb.com/cover.jpg");
  assert.deepEqual(film.tags, ["film"]);
  assert.deepEqual(film.genres, ["animation"]);
  assert.equal(film.source, undefined);
  await assert.rejects(
    scrape(imdb, async (url, _, json) => ({
      url: url.href,
      body: json
        ? '{"meta":{"name":"Wrong","id":"tt1234567"}}'
        : "<title>Robot check</title>",
    })),
    /No matching/,
  );
  let count = 0;
  await assert.rejects(
    scrape("https://imdb.com.example.org/title/tt2056785/", async () => {
      count++;
      throw Error("403");
    }),
    /403/,
  );
  assert.equal(count, 1);
});

test("dates retain source precision, validate the calendar, and filter public and older libraries", () => {
  for (const date of ["2024", "2024-02", "2024-02-29"])
    assert.ok(itemDate.safeParse(date).success);
  for (const date of [
    "2023-02-29",
    "2024-00",
    "2024-13",
    "2024-11-31",
    "2024-2",
    "",
  ])
    assert.ok(!itemDate.safeParse(date).success);
  assert.equal(
    extract(
      '<meta property="article:published_time" content="2024-02-29T23:59:59-05:00">',
      "https://example.org",
    ).date,
    "2024-02-29",
  );
  const lib = sample();
  const key = crypto.randomUUID();
  lib.filters[0].token = key;
  lib.filters[0].query = ".cd";
  assert.ok(librarySchema.safeParse(lib).success);
  assert.equal(match(lib.items[0], "1999-02 .cd"), false);
  lib.items[0].date = "1999-02-18";
  assert.equal(match(lib.items[0], "1999-02 .cd"), true);
  assert.equal(
    shared(librarySchema.parse(lib), key).library.items[0].date,
    "1999-02-18",
  );
});
