import test from "node:test";
import assert from "node:assert/strict";
import { extract, finalizeImport, scrape } from "../lib/import.ts";
import { itemDate, librarySchema, match, shared } from "../lib/model.ts";
import { sample } from "../lib/demo.ts";
import { largerPoster, preferPoster } from "../lib/importers/common.ts";
import {
  enrichIMDb,
  pickCinemeta,
  titlesAgree,
} from "../lib/importers/imdb.ts";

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
    score: 79,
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
  assert.equal(film.score, 87);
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
  assert.equal(film.score, null);
  assert.deepEqual(film.tags, ["film"]);
  assert.deepEqual(film.genres, ["animation"]);
});

test("finalizeImport keeps type tags and only library-matching genres", () => {
  const film = {
    title: "Wildwood",
    author: "Travis Knight",
    description: "",
    image: lbPoster,
    score: 87,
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

test("preferPoster and largerPoster pick portrait artwork", () => {
  assert.equal(preferPoster(lbBackdrop, lbPoster), lbPoster);
  assert.equal(
    largerPoster("https://images.metahub.space/poster/small/tt2056785/img"),
    "https://images.metahub.space/poster/medium/tt2056785/img",
  );
});

test("blocked IMDb requests use only the exact title ID and normalize low ratings on a ten-point scale", async () => {
  const requests = [];
  const film = await scrape(
    imdb + "?ref_=private",
    async (url, signal, json) => {
      requests.push(url.href);
      if (!json) throw Error("403");
      if (url.href.includes("/meta/series/"))
        return { url: url.href, body: "{}" };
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
  assert.deepEqual(
    requests.sort(),
    [
      "https://www.imdb.com/title/tt2056785/?ref_=private",
      "https://v3-cinemeta.strem.io/meta/movie/tt2056785.json",
      "https://v3-cinemeta.strem.io/meta/series/tt2056785.json",
    ].sort(),
  );
  assert.deepEqual(film, {
    title: "Wildwood",
    description: "Synopsis.",
    author: "Travis Knight",
    image: "https://images.metahub.space/poster/medium/tt2056785/img",
    date: "2026-10-23",
    score: 43,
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
  assert.equal(film.score, 41);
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

test("titlesAgree normalizes punctuation and partial titles", () => {
  assert.ok(titlesAgree("The Rehearsal", "the rehearsal"));
  assert.ok(
    titlesAgree("Miss Kobayashi's Dragon Maid", "Miss Kobayashis Dragon Maid"),
  );
  assert.equal(
    titlesAgree("The Ghost in the Shell", "Don't Play the Fool..."),
    false,
  );
});

test("pickCinemeta prefers series with poster over incomplete or mismatched movie stubs", () => {
  const wrongMovie = {
    id: "tt36517689",
    imdb_id: "tt36517689",
    name: "Don't Play the Fool...",
    poster: "https://images.metahub.space/poster/small/tt36517689/img",
    releaseInfo: "1997",
    director: ["Valery Chikov"],
    imdbRating: "7.3",
  };
  const ghostSeries = {
    id: "tt36517689",
    imdb_id: "tt36517689",
    name: "The Ghost in the Shell",
    poster: "https://images.metahub.space/poster/small/tt36517689/img",
    releaseInfo: "2026",
    released: "2026-07-07T00:00:00.000Z",
    genres: ["Animation", "Action", "Sci-Fi"],
    imdbRating: "7.3",
    description: "Series synopsis.",
  };
  assert.deepEqual(pickCinemeta(wrongMovie, ghostSeries, null)?.kind, "series");
  assert.deepEqual(
    pickCinemeta(wrongMovie, ghostSeries, {
      title: "The Ghost in the Shell",
      author: "",
      description: "",
      image: "",
      tags: ["tv"],
      score: null,
    })?.meta.name,
    "The Ghost in the Shell",
  );

  const rehearsalMovie = {
    id: "tt10802170",
    name: "The Rehearsal",
    imdbRating: "8.5",
    releaseInfo: "2022–",
    description: "Stub.",
  };
  const rehearsalSeries = {
    id: "tt10802170",
    imdb_id: "tt10802170",
    name: "The Rehearsal",
    poster: "https://images.metahub.space/poster/small/tt10802170/img",
    releaseInfo: "2022–",
    released: "2022-07-15T00:00:00.000Z",
    genres: ["Documentary", "Comedy"],
    imdbRating: "8.5",
    description: "Full synopsis.",
  };
  assert.equal(
    pickCinemeta(rehearsalMovie, rehearsalSeries, null)?.kind,
    "series",
  );

  const edward = {
    id: "tt0099487",
    imdb_id: "tt0099487",
    name: "Edward Scissorhands",
    poster: "https://images.metahub.space/poster/small/tt0099487/img",
    releaseInfo: "1990",
    released: "1990-12-14T00:00:00.000Z",
    director: ["Tim Burton"],
    genres: ["Drama", "Fantasy"],
    imdbRating: "7.8",
    description: "A boy with scissors for hands.",
  };
  assert.equal(pickCinemeta(edward, null, null)?.kind, "movie");
});

test("Cinemeta series imports use the tv tag with poster, date and score", async () => {
  const catalog = {
    tt36517689: {
      movie: {
        id: "tt36517689",
        imdb_id: "tt36517689",
        name: "Don't Play the Fool...",
        poster: "https://live.metahub.space/poster/small/tt36517689/img",
        releaseInfo: "1997",
        director: ["Valery Chikov"],
        imdbRating: "7.3",
        description: "Wrong film.",
      },
      series: {
        id: "tt36517689",
        imdb_id: "tt36517689",
        name: "The Ghost in the Shell",
        poster: "https://images.metahub.space/poster/small/tt36517689/img",
        releaseInfo: "2026",
        released: "2026-07-07T00:00:00.000Z",
        genres: ["Animation", "Action", "Sci-Fi"],
        imdbRating: "7.3",
        description: "Anime series.",
      },
    },
    tt10802170: {
      movie: {
        id: "tt10802170",
        name: "The Rehearsal",
        imdbRating: "8.5",
        releaseInfo: "2022–",
        description: "Nathan Fielder gives people a chance to rehearse.",
      },
      series: {
        id: "tt10802170",
        imdb_id: "tt10802170",
        name: "The Rehearsal",
        poster: "https://images.metahub.space/poster/small/tt10802170/img",
        releaseInfo: "2022–",
        released: "2022-07-15T00:00:00.000Z",
        genres: ["Documentary", "Comedy"],
        imdbRating: "8.5",
        description: "Nathan Fielder gives people a chance to rehearse.",
      },
    },
    tt6185782: {
      movie: {
        id: "tt6185782",
        name: "Miss Kobayashi's Dragon Maid",
        imdbRating: "7.7",
        releaseInfo: "2017–2022",
        description: "Office worker Kobayashi.",
      },
      series: {
        id: "tt6185782",
        imdb_id: "tt6185782",
        name: "Miss Kobayashi's Dragon Maid",
        poster: "https://images.metahub.space/poster/small/tt6185782/img",
        releaseInfo: "2017–2022",
        released: "2017-01-12T00:00:00.000Z",
        genres: ["Animation", "Comedy", "Fantasy"],
        imdbRating: "7.7",
        description: "Office worker Kobayashi.",
      },
    },
    tt0099487: {
      movie: {
        id: "tt0099487",
        imdb_id: "tt0099487",
        name: "Edward Scissorhands",
        poster: "https://images.metahub.space/poster/small/tt0099487/img",
        releaseInfo: "1990",
        released: "1990-12-14T00:00:00.000Z",
        director: ["Tim Burton"],
        genres: ["Drama", "Fantasy", "Romance"],
        imdbRating: "7.8",
        description: "A boy with scissors for hands.",
      },
      series: null,
    },
  };

  async function fromCatalog(id) {
    return enrichIMDb(id, null, async (url) => {
      const kind = url.pathname.includes("/series/") ? "series" : "movie";
      const meta = catalog[id][kind];
      return JSON.stringify(meta ? { meta } : {});
    });
  }

  const ghost = await fromCatalog("tt36517689");
  assert.equal(ghost.title, "The Ghost in the Shell");
  assert.deepEqual(ghost.tags, ["tv"]);
  assert.equal(
    ghost.image,
    "https://images.metahub.space/poster/medium/tt36517689/img",
  );
  assert.equal(ghost.date, "2026-07-07");
  assert.equal(ghost.score, 73);
  assert.deepEqual(ghost.genres, ["animation", "action", "sci-fi"]);
  assert.deepEqual(finalizeImport(ghost, ["animation", "sci-fi"]).tags, [
    "tv",
    "animation",
    "sci-fi",
  ]);
  assert.deepEqual(finalizeImport(ghost, []).tags, ["tv"]);

  const rehearsal = await fromCatalog("tt10802170");
  assert.equal(rehearsal.title, "The Rehearsal");
  assert.deepEqual(rehearsal.tags, ["tv"]);
  assert.ok(rehearsal.image.includes("/poster/medium/"));
  assert.equal(rehearsal.date, "2022-07-15");
  assert.equal(rehearsal.score, 85);

  const maid = await fromCatalog("tt6185782");
  assert.equal(maid.title, "Miss Kobayashi's Dragon Maid");
  assert.deepEqual(maid.tags, ["tv"]);
  assert.ok(maid.image.includes("/poster/medium/"));
  assert.equal(maid.date, "2017-01-12");
  assert.equal(maid.score, 77);

  const edward = await fromCatalog("tt0099487");
  assert.equal(edward.title, "Edward Scissorhands");
  assert.deepEqual(edward.tags, ["film"]);
  assert.equal(edward.author, "Tim Burton");
  assert.equal(edward.date, "1990-12-14");
  assert.equal(edward.score, 78);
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
  lib.filters[0].query = "1999-02 .cd";
  assert.ok(librarySchema.safeParse(lib).success);
  assert.equal(match(lib.items[0], lib.filters[0].query), false);
  lib.items[0].date = "1999-02-18";
  assert.equal(
    shared(librarySchema.parse(lib), key).library.items[0].date,
    "1999-02-18",
  );
});
