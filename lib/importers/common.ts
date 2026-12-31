import { itemDate, normalizeTag, type Item } from "../model.ts";

export type Metadata = Pick<
  Item,
  "title" | "description" | "author" | "date" | "image" | "tags" | "score"
> & {
  source?: string;
  /** Normalized genres extracted for library-tag matching; never sent to clients. */
  genres?: string[];
};

export function scoreOf(
  value: unknown,
  maximum?: unknown,
  minimum: unknown = 0,
) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const found = String(value)
    .trim()
    .replace(",", ".")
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
export function display(v: unknown): string {
  if (Array.isArray(v)) return v.map(display).filter(Boolean).join(", ");
  if (v && typeof v === "object")
    return display((v as Record<string, unknown>).name);
  return typeof v === "string" ? v.trim() : "";
}
export function firstDate(...values: unknown[]) {
  for (const value of values) {
    if (typeof value !== "string" && typeof value !== "number") continue;
    const date = String(value)
      .trim()
      .split(/[T ]\d{2}:/)[0];
    if (itemDate.safeParse(date).success) return date;
  }
}
export function imageUrl(src: unknown, base?: string) {
  if (typeof src !== "string" || !src) return "";
  try {
    const u = new URL(src, base);
    if (
      /^https?:$/.test(u.protocol) &&
      !u.username &&
      !u.password &&
      u.href.length <= 2048
    )
      return u.href;
  } catch {}
  return "";
}

/** Prefer portrait posters over landscape backdrops when both are present. */
export function preferPoster(...candidates: string[]) {
  const urls = candidates.filter(Boolean);
  if (urls.length <= 1) return urls[0] || "";
  return urls.slice().sort((a, b) => portraitScore(b) - portraitScore(a))[0];
}

function portraitScore(url: string) {
  // Letterboxd/Metahub-style: ...-0-600-0-900-crop or ...-1200-1200-675-675-crop
  const sized = url.match(/-(\d+)-(\d+)-(\d+)-(\d+)-crop/i);
  if (sized) {
    const [a, b, c, d] = sized.slice(1).map(Number);
    if (a === 0 && c === 0 && b > 0) return d / b;
    if (a > 0) return c / a;
  }
  if (/film-poster|\/poster\//i.test(url)) return 1.5;
  if (/backdrop|background|\/sm\/upload\//i.test(url)) return 0.56;
  return 1;
}

/** Cinemeta metahub posters ship a larger /poster/medium/ variant. */
export function largerPoster(src: unknown, base?: string) {
  const url = imageUrl(src, base);
  return url.replace(/\/poster\/small\//i, "/poster/medium/");
}

export function tagsOf(...values: unknown[]) {
  return [
    ...new Set(
      values
        .flatMap((v) => display(v).split(/[,;]/))
        .map(normalizeTag)
        .filter(Boolean),
    ),
  ].slice(0, 10);
}

/**
 * Keep type tags always; add extracted genres that already exist in the library
 * (case-insensitive via normalizeTag). Drop the internal `genres` field.
 */
export function finalizeImport(
  meta: Metadata,
  libraryTags: string[],
): Omit<Metadata, "genres"> {
  const known = new Map<string, string>();
  for (const name of libraryTags) {
    const key = normalizeTag(name);
    if (key && !known.has(key)) known.set(key, name);
  }
  const matched = (meta.genres ?? [])
    .map((genre) => known.get(normalizeTag(genre)))
    .filter((name): name is string => Boolean(name));
  const { genres: _genres, ...rest } = meta;
  // Keep the library's spelling for matched genres; type tags stay normalized.
  return {
    ...rest,
    tags: [...new Set([...meta.tags, ...matched])].slice(0, 10),
  };
}
