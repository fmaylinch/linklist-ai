import { parseQuery } from "./model.ts";

/** Path names and app routes that cannot be claimed as a username. */
export const reservedUsernames = new Set([
  "admin",
  "api",
  "settings",
  "share",
  "u",
  "demo",
  "login",
  "signin",
  "signup",
  "account",
  "auth",
  "static",
  "assets",
  "opengraph-image",
  "manifest",
  "favicon",
  "robots",
  "sitemap",
  "maylinks",
  "linklist",
  "profile",
  "user",
  "users",
  "public",
  "help",
  "about",
]);

const handlePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function usernameError(value: unknown) {
  const username = String(value ?? "")
    .trim()
    .toLowerCase();
  if (!username) return "Enter a username.";
  if (username.length < 3 || username.length > 30)
    return "Usernames must be 3 to 30 characters.";
  if (!handlePattern.test(username))
    return "Use lowercase letters, numbers, and single hyphens.";
  if (reservedUsernames.has(username)) return "That username is reserved.";
  return "";
}

export function validUsername(value: unknown) {
  const username = String(value ?? "")
    .trim()
    .toLowerCase();
  return usernameError(username) ? null : username;
}

export function slugError(value: unknown) {
  const slug = String(value ?? "")
    .trim()
    .toLowerCase();
  if (!slug) return "Enter a link slug.";
  if (slug.length > 60) return "Link slugs must be at most 60 characters.";
  if (!handlePattern.test(slug))
    return "Use lowercase letters, numbers, and single hyphens.";
  return "";
}

export function validSlug(value: unknown) {
  const slug = String(value ?? "")
    .trim()
    .toLowerCase();
  return slugError(slug) ? null : slug;
}

/** Lowercase ASCII slug: letters and digits, hyphen separators. */
export function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

/** `.film | .tv` and `.film .tv` both become `film-tv`. */
export function slugFromQuery(query: string) {
  const tags = parseQuery(query).flatMap((group) => group.tags);
  const slug = slugify(tags.join("-")).slice(0, 60).replace(/-+$/g, "");
  return slug || "list";
}

/** Backfill a username from the display name, falling back to `user`. */
export function usernameFromName(name: string) {
  let base = slugify(name).slice(0, 30).replace(/-+$/g, "");
  if (base.length < 3 || reservedUsernames.has(base) || !handlePattern.test(base))
    base = "user";
  return base;
}

/** `ferran`, then `ferran-2`, `ferran-3`, keeping the max length. */
export function dedupeHandle(base: string, taken: Set<string>, max: number) {
  const fit = (value: string) => value.slice(0, max).replace(/-+$/g, "");
  let candidate = fit(base) || "list";
  if (!taken.has(candidate)) return candidate;
  for (let n = 2; n < 1000; n++) {
    const suffix = "-" + n;
    candidate = fit(base).slice(0, Math.max(1, max - suffix.length)).replace(/-+$/g, "") + suffix;
    if (!taken.has(candidate)) return candidate;
  }
  throw new Error("Could not allocate a unique name.");
}

export function profileTitle(name: string, username: string) {
  const display = name.trim() || username;
  return display + " (@" + username + ") · MayLinks";
}

export function profileDescription(name: string, count: number) {
  const display = name.trim() || "This user";
  const possessive = /s$/i.test(display) ? display + "'" : display + "'s";
  const lists = count === 1 ? "1 list" : count + " lists";
  return possessive + " public lists on MayLinks · " + lists;
}
