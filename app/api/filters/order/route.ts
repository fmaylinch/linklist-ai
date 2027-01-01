import { identity, db, error, jsonRequest } from "../../../../lib/server";
import { filterOrderSchema } from "../../../../lib/model";

export async function PUT(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await identity(req);
  if (!user) return error("Sign in again to save changes.", 401);
  const data = filterOrderSchema.safeParse(await req.json().catch(() => null));
  if (!data.success) return error("Check the filter order.");
  await (await db()).store.reorderFilters(user.id, data.data.ids);
  return Response.json({ ok: true });
}
