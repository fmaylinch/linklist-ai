import { validSlug, validUsername } from "../../../../../lib/handles";
import { configured, db, error } from "../../../../../lib/server";

export async function GET(
  _: Request,
  ctx: { params: Promise<{ username: string; slug: string }> },
) {
  const params = await ctx.params;
  const username = validUsername(params.username);
  const slug = validSlug(params.slug);
  let result = null;
  if (configured() && username && slug) {
    const store = (await db()).store;
    const profile = await store.resolveUsername(username);
    if (profile) result = await store.findPublic(profile.id, slug);
  }
  return result
    ? Response.json(result, {
        headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
      })
    : error("This link is private or no longer available.", 404);
}
