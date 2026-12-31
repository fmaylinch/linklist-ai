import { configured, db, error } from "../../../../lib/server";
import { z } from "zod";
export async function GET(
  _: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const result =
    configured() && z.uuid().safeParse(id).success
      ? await (await db()).store.findPublic(id)
      : null;
  return result
    ? Response.json(result, {
        headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
      })
    : error("This link is private or no longer available.", 404);
}
