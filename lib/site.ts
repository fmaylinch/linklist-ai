/** Canonical site origin for absolute Open Graph image URLs. */
export function siteUrl() {
  const auth = process.env.BETTER_AUTH_URL?.trim();
  if (auth) return new URL(auth);
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (production)
    return new URL(
      production.startsWith("http") ? production : "https://" + production,
    );
  return new URL("https://may-links.vercel.app");
}
