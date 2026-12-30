import { itemDate, normalizeTag, type Item } from "../model.ts";

export type Metadata = Pick<
  Item,
  "title" | "description" | "author" | "date" | "image" | "tags" | "score"
> & { source?: string };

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
