import { z } from "zod";

import { names } from "./generated-icons/names.ts";
export const shortcuts = [
  "Music",
  "Disc",
  "Vinyl",
  "Film",
  "Book",
  "Globe",
  "Headphones",
  "Camera",
  "Palette",
  "Heart",
  "Star",
  "Gamepad",
  "Tv",
  "Guitar",
  "Mic",
  "Code",
  "Bookmark",
  "Coffee",
  "Map",
  "Newspaper",
  "ShoppingBag",
  "Utensils",
  "Podcast",
  "Monitor",
  "Radio",
  "Zap",
  "Sparkles",
  "Layers",
] as const;
// Older libraries also use Lucide aliases (Music, Podcast) and Vinyl.
const validIcons = new Set([...names, ...shortcuts]);
const tagName = z.string().regex(/^[\p{L}\p{M}\p{N}_+-]{1,48}$/u);
export const tagSchema = z.object({
  name: tagName,
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  icon: z
    .string()
    .refine((name) => validIcons.has(name))
    .optional(),
});
/** PUT /api/tags body: bare tag, optional previous name for rename. */
export const tagWriteSchema = tagSchema.extend({
  old: tagName.optional(),
});
/** DELETE /api/tags body. */
export const tagDeleteSchema = z.object({ name: tagName });
const url = z
  .string()
  .max(2048)
  .refine((v) => {
    try {
      const u = new URL(v);
      return /^https?:$/.test(u.protocol) && !u.username && !u.password;
    } catch {
      return false;
    }
  });
// Preserve the precision supplied by the source, without inventing a day.
export const itemDate = z.union([
  z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/),
  z.iso.date(),
]);
export const itemSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(256),
  author: z.string().max(180),
  description: z.string().max(4000),
  image: z.union([
    url,
    z.literal(""),
    z.string().regex(/^\/covers\/[0-5]\.webp$/),
  ]),
  date: itemDate.optional(),
  tags: z.array(tagName).max(30),
  added: z.number().int(),
  links: z
    .array(z.object({ name: z.string().max(100), url }))
    .min(1)
    .max(20),
});
export const filterSchema = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(64),
    query: z.string().trim().min(1).max(512),
    token: z.uuid().nullable(),
    // Old clients and snapshots can still contain this restriction. Removing
    // it broadens the query, so the owner must explicitly share it again.
    favorites: z.boolean().optional(),
  })
  .transform(({ favorites, ...filter }) =>
    favorites ? { ...filter, token: null } : filter,
  );
export const librarySchema = z.object({
  items: z.array(itemSchema).max(5000),
  tags: z.array(tagSchema).max(2000),
  filters: z.array(filterSchema).max(500),
});
export type Library = z.infer<typeof librarySchema>;
export type Item = z.infer<typeof itemSchema>;
export type Tag = z.infer<typeof tagSchema>;
export type Saved = z.infer<typeof filterSchema>;
export const empty: Library = { items: [], tags: [], filters: [] };
export function normalizeTag(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/^\./, "")
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{M}\p{N}_+-]/gu, "")
    .slice(0, 48);
}
/** Split a tags field into unique normalized names (case-insensitive). */
export function parseTags(text: string) {
  return [
    ...new Set(
      text
        .split(/[\s,]+/)
        .map(normalizeTag)
        .filter(Boolean),
    ),
  ];
}
/** Add or remove a tag name from a comma-separated tags field. */
export function toggleTagText(text: string, name: string) {
  const tag = normalizeTag(name);
  if (!tag) return text;
  const current = parseTags(text);
  const next = current.includes(tag)
    ? current.filter((n) => n !== tag)
    : [...current, tag];
  return next.join(", ");
}
/**
 * Structural URL path segments (e.g. IMDb `/title/`) that are not content.
 * Substring search used to match "title" against every IMDb link.
 */
const urlBoilerplate = new Set([
  "title",
  "titles",
  "film",
  "films",
  "album",
  "albums",
  "book",
  "books",
  "watch",
  "view",
  "name",
  "people",
  "list",
  "lists",
  "search",
  "genre",
  "genres",
  "tag",
  "tags",
  "en",
  "uk",
  "us",
  "www",
  "m",
]);

/** Host + distinctive path segments from a link URL (no boilerplate). */
export function linkSearchParts(href: string) {
  try {
    const u = new URL(href);
    const host = u.hostname.replace(/^www\./, "");
    const path = u.pathname
      .split("/")
      .filter(Boolean)
      .filter((part) => !urlBoilerplate.has(part.toLowerCase()));
    return [host, ...path];
  } catch {
    return [href];
  }
}

/** Lowercased, accent-stripped blob of searchable item values (not JSON keys). */
export function searchText(item: Item) {
  return [
    item.title,
    item.author,
    item.description,
    ...item.tags,
    ...item.links.flatMap((l) => [l.name, ...linkSearchParts(l.url)]),
    item.date ?? "",
    new Date(item.added).toJSON()?.slice(0, 10) ?? "",
  ]
    .join(" ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}
export function match(item: Item, query: string) {
  const haystack = searchText(item);
  return query
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .every((term) =>
      term.startsWith(".")
        ? item.tags.includes(term.slice(1))
        : haystack.includes(term),
    );
}
export function shared(lib: Library, token: string) {
  const filter = lib.filters.find((f) => f.token === token);
  if (!filter) return null;
  const items = lib.items.filter((i) => match(i, filter.query));
  const names = new Set(items.flatMap((i) => i.tags));
  return {
    name: filter.name,
    library: {
      items,
      tags: lib.tags.filter((t) => names.has(t.name)),
      filters: [],
    },
  };
}
export function updateTagQuery(query: string, old: string, name?: string) {
  const term = "." + old;
  const parts = query.split(/(\s+)/);
  if (!parts.some((w) => w.toLowerCase() === term)) return query;
  const updated = parts
    .map((w) => (w.toLowerCase() === term ? (name ? "." + name : "") : w))
    .join("");
  return name ? updated : updated.trim().replace(/\s+/g, " ");
}
export function deleteTag(lib: Library, name: string) {
  let items = 0,
    filters = 0,
    removed = 0,
    links = 0;
  const library: Library = {
    tags: lib.tags.filter((t) => t.name !== name),
    items: lib.items.map((item) => {
      if (!item.tags.includes(name)) return item;
      items++;
      return { ...item, tags: item.tags.filter((t) => t !== name) };
    }),
    filters: lib.filters.flatMap((filter) => {
      const query = updateTagQuery(filter.query, name);
      if (query === filter.query) return [filter];
      filters++;
      if (filter.token) links++;
      if (!query) {
        removed++;
        return [];
      }
      // Dropping a constraint must never publish additional items.
      return [{ ...filter, query, token: null }];
    }),
  };
  return { library, items, filters, removed, links };
}
export function changeTag(lib: Library, tag: Tag, old?: string): Library {
  if (!old) return { ...lib, tags: [...lib.tags, tag] };
  return {
    tags: lib.tags.map((t) => (t.name === old ? tag : t)),
    items: lib.items.map((i) => ({
      ...i,
      tags: i.tags.map((t) => (t === old ? tag.name : t)),
    })),
    filters: lib.filters.map((f) => ({
      ...f,
      query: updateTagQuery(f.query, old, tag.name),
    })),
  };
}
export function withItem(lib: Library, item: Item): Library {
  const tags = [
    ...lib.tags,
    ...item.tags
      .filter((n) => !lib.tags.some((t) => t.name === n))
      .map((name) => ({ name })),
  ];
  return {
    ...lib,
    tags,
    items: [item, ...lib.items.filter((v) => v.id !== item.id)],
  };
}
