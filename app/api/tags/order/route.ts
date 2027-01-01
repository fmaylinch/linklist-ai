import { identity, db, error, jsonRequest } from "../../../../lib/server";
import { tagOrderSchema } from "../../../../lib/model";

export async function PUT(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await identity(req);
  if (!user) return error("Sign in again to save changes.", 401);
  const data = tagOrderSchema.safeParse(await req.json().catch(() => null));
  if (!data.success) return error("Check the tag order.");
  await (await db()).store.reorderTags(user.id, data.data.names);
  return Response.json({ ok: true });
}
