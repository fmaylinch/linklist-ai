import { z } from "zod";
import { identity, db, error, jsonRequest } from "../../../lib/server";
import { filterSchema, isPublicQuery } from "../../../lib/model";

export async function PUT(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await identity(req);
  if (!user) return error("Sign in again to save changes.", 401);
  const data = filterSchema.safeParse(await req.json().catch(() => null));
  if (!data.success) return error("Check the filter name and query.");
  if (data.data.token && !isPublicQuery(data.data.query))
    return error("Public links support tags only.", 400);
  if (!(await (await db()).store.upsertFilter(user.id, data.data)))
    return error("That filter belongs to another library.", 403);
  return Response.json({ ok: true });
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
