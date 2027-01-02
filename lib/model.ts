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
const tagColor = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i)
  .optional();
const tagIcon = z
  .string()
  .refine((name) => validIcons.has(name))
  .optional();
export const tagSchema = z.object({
  name: tagName,
  color: tagColor,
  icon: tagIcon,
});
/** PUT /api/tags body: bare tag, optional previous name for rename. */
export const tagWriteSchema = tagSchema.extend({
  old: tagName.optional(),
});
/** DELETE /api/tags body. */
export const tagDeleteSchema = z.object({ name: tagName });
/** PUT /api/tags/order body. Unknown names are ignored by the store. */
export const tagOrderSchema = z.object({
  names: z.array(tagName).max(2000),
});
/** PUT /api/filters/order body. Unknown ids are ignored by the store. */
export const filterOrderSchema = z.object({
  ids: z.array(z.uuid()).max(500),
});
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
  recommended: z.string().trim().max(180).default(""),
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
    shared: z.boolean().default(false),
    slug: z.string().trim().min(1).max(60).nullable().optional(),
    icon: tagIcon,
    color: tagColor,
    // Old clients and snapshots can still contain this restriction. Removing
    // it broadens the query, so the owner must explicitly share it again.
    favorites: z.boolean().optional(),
  })
  .transform(({ favorites, ...filter }) =>
    favorites ? { ...filter, shared: false } : filter,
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
 * Lowercased, accent-stripped blob of searchable item values.
 * Tag names are excluded: only `.tag` terms match tags.
 * Links (names and URLs) are excluded so path segments like IMDb `/title/`
 * never match ordinary text queries.
 * Recommended names are stored as `r:<name>` tokens so `r:david` matches.
 */
export function searchText(item: Item) {
  const recommended = (item.recommended ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((name) => "r:" + name);
  return [
    item.title,
    item.author,
    item.description,
    item.date ?? "",
    new Date(item.added).toJSON()?.slice(0, 10) ?? "",
    ...recommended,
  ]
    .join(" ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}
export function foldQuery(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
export type QueryGroup = { tags: string[]; words: string[] };
/** Standalone `or` (any case) is the OR operator, same as `|`. */
const OR_TOKEN = /(^|[\s|])or(?=$|[\s|])/gi;
/** Split a query into OR groups on `|` or a standalone `or`. Empty groups stay as "". */
export function splitQueryGroups(query: string) {
  return query
    .replace(OR_TOKEN, "$1|")
    .split("|")
    .map((part) => part.trim());
}
/** Split on `|` or standalone `or` into OR groups. Empty groups are dropped. AND is implicit in a group. */
export function parseQuery(query: string): QueryGroup[] {
  return splitQueryGroups(query)
    .map((part) => {
      const tags: string[] = [];
      const words: string[] = [];
      for (const term of foldQuery(part).split(/\s+/).filter(Boolean)) {
        if (term.startsWith(".")) {
          const name = term.slice(1);
          if (name) tags.push(name);
        } else words.push(term);
      }
      return { tags, words };
    })
    .filter((group) => group.tags.length || group.words.length);
}
function matchGroup(item: Item, group: QueryGroup, haystack: string) {
  return (
    group.tags.every((tag) => item.tags.includes(tag)) &&
    group.words.every((word) => haystack.includes(word))
  );
}
export function match(item: Item, query: string) {
  const groups = parseQuery(query);
  if (!groups.length) return true;
  const haystack = searchText(item);
  return groups.some((group) => matchGroup(item, group, haystack));
}
/** Compare saved-filter queries the same way matching folds case and `or`. */
export function normalizeSavedQuery(query: string) {
  return splitQueryGroups(query)
    .map((part) => foldQuery(part).split(/\s+/).filter(Boolean).join(" "))
    .filter(Boolean)
    .join(" | ");
}
export function matchingSavedFilter<T extends { query: string }>(
  query: string,
  filters: T[],
) {
  const needle = normalizeSavedQuery(query);
  if (!needle) return undefined;
  return filters.find((filter) => normalizeSavedQuery(filter.query) === needle);
}
/** Filter chips when idle with an empty or saved query; otherwise tag chips. */
export function chipRowMode({
  share = false,
  focused,
  query,
  filters,
}: {
  share?: boolean;
  focused: boolean;
  query: string;
  filters: { id: string; query: string }[];
}) {
  if (share || !filters.length || focused)
    return { mode: "tags" as const, activeId: undefined };
  if (!normalizeSavedQuery(query))
    return { mode: "filters" as const, activeId: undefined };
  const match = matchingSavedFilter(query, filters);
  if (match) return { mode: "filters" as const, activeId: match.id };
  return { mode: "tags" as const, activeId: undefined };
}
export function queryHasTag(query: string, name: string) {
  const tag = foldQuery(name);
  return parseQuery(query).some((group) => group.tags.includes(tag));
}
/** Saved filters accept only `.tag` terms plus `|` or standalone `or`. */
export function isTagQuery(query: string) {
  const groups = parseQuery(query);
  return (
    groups.length > 0 &&
    groups.every((group) => group.tags.length > 0 && group.words.length === 0)
  );
}
function joinQueryGroups(groups: string[]) {
  return groups.filter(Boolean).join(" | ");
}
/** Toggle `.tag` in the last OR group so chips stay simple with `|` or `or`. */
export function toggleQueryTag(query: string, name: string) {
  const term = "." + foldQuery(name);
  const parts = splitQueryGroups(query);
  const last = parts.pop() ?? "";
  const words = last.split(/\s+/).filter(Boolean);
  const next = words.some((word) => foldQuery(word) === term)
    ? words.filter((word) => foldQuery(word) !== term)
    : [...words, term];
  return joinQueryGroups([...parts, next.join(" ")]);
}
/** Long-press: add `.tag` as a new OR group, or remove it when it is already its own group. */
export function orQueryTag(query: string, name: string) {
  const term = "." + foldQuery(name);
  const groups = splitQueryGroups(query).filter(Boolean);
  const own = groups.flatMap((group, i) => {
    const tokens = group.split(/\s+/).filter(Boolean);
    return tokens.length === 1 && foldQuery(tokens[0]) === term ? [i] : [];
  });
  if (own.length)
    return joinQueryGroups(groups.filter((_, i) => !own.includes(i)));
  return joinQueryGroups([...groups, term]);
}
export function shared(lib: Library, id: string) {
  const filter = lib.filters.find((f) => f.id === id && f.shared);
  if (!filter) return null;
  const items = isTagQuery(filter.query)
    ? lib.items.filter((i) => match(i, filter.query))
    : [];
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
  const term = "." + foldQuery(old);
  const parts = query.split(/(\s+|\|)/);
  if (!parts.some((w) => foldQuery(w) === term)) return query;
  const updated = parts
    .map((w) => (foldQuery(w) === term ? (name ? "." + name : "") : w))
    .join("");
  if (name) return updated.replace(/[^\S|]+/g, " ").trim();
  return splitQueryGroups(updated)
    .map((group) => group.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" | ");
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
      if (filter.shared) links++;
      if (!query) {
        removed++;
        return [];
      }
      // Dropping a constraint must never publish additional items.
      return [{ ...filter, query, shared: false }];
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
/** Apply a requested order, ignoring unknown keys and keeping omitted items last. */
export function applyOrder<T>(
  items: T[],
  keys: string[],
  id: (item: T) => string,
) {
  const byId = new Map(items.map((item) => [id(item), item]));
  const seen = new Set<string>();
  const next: T[] = [];
  for (const key of keys) {
    const item = byId.get(key);
    if (!item || seen.has(key)) continue;
    seen.add(key);
    next.push(item);
  }
  for (const item of items) if (!seen.has(id(item))) next.push(item);
  return next;
}
/** Fisher-Yates shuffle. Does not mutate the input. */
export const itemSorts = [
  "Recently added",
  "Newest date",
  "Title",
  "Shuffle",
] as const;
export type ItemSort = (typeof itemSorts)[number];

/** Default directions: newest added, newest date, title A to Z. */
export function compareItems(
  a: { title: string; date?: string; added: number },
  b: { title: string; date?: string; added: number },
  sort: Exclude<ItemSort, "Shuffle">,
  reversed = false,
) {
  const direction = reversed ? -1 : 1;
  if (sort === "Title") return direction * a.title.localeCompare(b.title);
  if (sort === "Newest date")
    return direction * (b.date ?? "").localeCompare(a.date ?? "");
  return direction * (b.added - a.added);
}

/** Ascending sorts point up; newest-first sorts point down until reversed. */
export function sortArrow(sort: ItemSort, reversed: boolean) {
  if (sort === "Shuffle") return null;
  const ascending = sort === "Title" ? !reversed : reversed;
  return ascending ? "up" : "down";
}

export function shuffleItems<T>(items: T[], random = Math.random) {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}
/** Keep a previous shuffle order; unknown ids stay last in their current order. */
export function orderByIds<T extends { id: string }>(items: T[], ids: string[]) {
  const rank = new Map(ids.map((id, index) => [id, index]));
  return [...items].sort(
    (a, b) => (rank.get(a.id) ?? ids.length) - (rank.get(b.id) ?? ids.length),
  );
}
/** Sort item tag names to match the library tag list. */
export function sortItemTags(tags: string[], order: { name: string }[]) {
  const rank = new Map(order.map((tag, i) => [tag.name, i]));
  return [...tags].sort(
    (a, b) => (rank.get(a) ?? order.length) - (rank.get(b) ?? order.length),
  );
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
