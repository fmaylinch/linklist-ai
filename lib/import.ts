import * as cheerio from "cheerio";
import { normalizeTag } from "./model.ts";
import { lookup } from "node:dns/promises";
import { get as http, Agent as HttpAgent } from "node:http";
import { get as https, Agent as HttpsAgent } from "node:https";
import ipaddr from "ipaddr.js";

export function scoreOf(
  value: unknown,
  maximum?: unknown,
  minimum: unknown = 0,
) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const found = String(value)
    .trim()
    .match(/^(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?)|(%))?$/);
  if (!found) return null;
  const n = Number(found[1]),
    max = Number(
      found[2] ??
        (found[3] ? 100 : (maximum ?? (n <= 5 ? 5 : n <= 10 ? 10 : 100))),
    ),
    min = Number(minimum);
  if (!Number.isFinite(max) || !(max > min) || n < min || n > max) return null;
  return Math.round((100 * (n - min)) / (max - min));
}
function display(v: unknown): string {
  if (Array.isArray(v)) return v.map(display).filter(Boolean).join(", ");
  if (v && typeof v === "object")
    return display((v as Record<string, unknown>).name);
  return typeof v === "string" ? v.trim() : "";
}
export function extract(html: string, url: string) {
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
        const parsed = JSON.parse($(el).text());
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
  const type = meta("og:type")[0]?.split(".")[0];
  const types: Record<string, string> = {
    MusicAlbum: "music",
    MusicRecording: "music",
    Movie: "film",
    Book: "books",
    video: "film",
    music: "music",
    book: "books",
    Article: "article",
  };
  const raw = [
    types[item["@type"]],
    types[type],
    ...meta("keywords", "article:tag", "music:genre"),
    display(item.keywords),
    display(item.genre),
  ];
  const tags = [
    ...new Set(
      raw
        .filter((v) => typeof v === "string")
        .flatMap((t) => t.split(/[,;]/))
        .map(normalizeTag)
        .filter(Boolean),
    ),
  ].slice(0, 10);
  const pic = Array.isArray(item.image) ? item.image[0] : item.image;
  let image = "";
  try {
    const src =
      meta("og:image", "twitter:image", "twitter:image:src")[0] ||
      pic?.url ||
      pic?.contentUrl ||
      pic;
    if (typeof src === "string" && src) {
      const u = new URL(src, url);
      if (
        /^https?:$/.test(u.protocol) &&
        !u.username &&
        !u.password &&
        u.href.length <= 2048
      )
        image = u.href;
    }
  } catch {}
  return {
    title: (
      meta("og:title", "twitter:title")[0] ||
      display(item.headline) ||
      display(item.name) ||
      $("title").first().text().trim() ||
      $("h1").first().text().trim()
    ).slice(0, 256),
    author: (
      display(item.byArtist || item.author || item.director || item.creator) ||
      meta(
        "author",
        "article:author",
        "music:musician",
        "twitter:creator",
      )[0] ||
      ""
    ).slice(0, 180),
    description: (
      meta("og:description", "description", "twitter:description")[0] ||
      display(item.description)
    ).slice(0, 4000),
    score: scoreOf(
      rating.ratingValue ?? meta("ratingValue", "rating", "og:rating")[0],
      rating.bestRating ?? meta("bestRating", "og:rating:scale")[0],
      rating.worstRating ?? 0,
    ),
    image,
    tags,
  };
}
export function publicIP(address: string) {
  const ip = ipaddr.process(address);
  return (
    ip.range() === "unicast" &&
    (ip.kind() === "ipv4" || (ip.toByteArray()[0] & 224) === 32)
  );
}
export async function scrape(input: string) {
  const signal = AbortSignal.timeout(8000);
  let url = new URL(input);
  for (let redirects = 0; redirects <= 4; redirects++) {
    if (
      !/^https?:$/.test(url.protocol) ||
      url.port ||
      url.username ||
      url.password
    )
      throw Error();
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const records = await lookup(host, { all: true });
    if (!records.length || !records.every((r) => publicIP(r.address)))
      throw Error();
    // Pin a validated DNS result to the connection. Recheck every redirect.
    const ip = records.find((r) => r.family === 4) ?? records[0];
    const res = await new Promise<import("node:http").IncomingMessage>(
      (resolve, reject) => {
        const get = url.protocol === "https:" ? https : http;
        const Agent = url.protocol === "https:" ? HttpsAgent : HttpAgent;
        // Explicit opt-in only for an egress proxy which enforces public destinations.
        const proxy =
          process.env.LINKLIST_TRUST_PROXY === "1" &&
          !!process.env.HTTPS_PROXY &&
          !!process.env.HTTP_PROXY;
        const agent = proxy
          ? new Agent({ proxyEnv: process.env, keepAlive: false })
          : false;
        get(
          url,
          {
            signal,
            agent,
            family: ip.family,
            lookup: proxy
              ? undefined
              : (_hostname, _opts, cb) => cb(null, ip.address, ip.family),
            headers: {
              "User-Agent": "Linklist/1.0 (metadata preview)",
              Accept: "text/html, application/xhtml+xml",
            },
          },
          resolve,
        ).on("error", reject);
      },
    );
    if (
      [301, 302, 303, 307, 308].includes(res.statusCode!) &&
      res.headers.location
    ) {
      res.destroy();
      url = new URL(res.headers.location, url);
      continue;
    }
    if (
      res.statusCode !== 200 ||
      !/^text\/html|^application\/xhtml\+xml/i.test(
        res.headers["content-type"] ?? "",
      )
    ) {
      res.destroy();
      throw Error();
    }
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const buf of res) {
      size += buf.length;
      if (size > 2_000_000) throw Error();
      chunks.push(buf);
    }
    return extract(Buffer.concat(chunks).toString("utf8"), url.href);
  }
  throw Error();
}
