import { z } from "zod";
import { identity, db, error, jsonRequest } from "../../../lib/server";
import { filterSchema, isTagQuery } from "../../../lib/model";

export async function PUT(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await identity(req);
  if (!user) return error("Sign in again to save changes.", 401);
  const data = filterSchema.safeParse(await req.json().catch(() => null));
  if (!data.success) return error("Check the filter name, query, icon and color.");
  if (!isTagQuery(data.data.query))
    return error("Saved filters support tags only.", 400);
  try {
    const saved = await (await db()).store.upsertFilter(user.id, data.data);
    if (!saved) return error("That filter belongs to another library.", 403);
    return Response.json(saved);
  } catch (err) {
    return error(err instanceof Error ? err.message : "Could not save the filter.");
  }
}

export async function DELETE(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await identity(req);
  if (!user) return error("Sign in again to save changes.", 401);
  const data = z
    .object({ id: z.uuid() })
    .safeParse(await req.json().catch(() => null));
  if (!data.success) return error("Missing filter.");
  if (!(await (await db()).store.deleteFilter(user.id, data.data.id)))
    return error("Filter not found.", 404);
  return Response.json({ ok: true });
}
