import { z } from "zod";
import { identity, db, error, jsonRequest } from "../../../lib/server";
import { itemSchema } from "../../../lib/model";

export async function PUT(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await identity(req);
  if (!user) return error("Sign in again to save changes.", 401);
  const data = itemSchema.safeParse(await req.json().catch(() => null));
  if (!data.success)
    return error(
      "Check your fields, links and tags. One or more values are invalid.",
    );
  if (!(await (await db()).store.upsertItem(user.id, data.data)))
    return error("That item belongs to another library.", 403);
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await identity(req);
  if (!user) return error("Sign in again to save changes.", 401);
  const data = z
    .object({ id: z.string().min(1).max(64) })
    .safeParse(await req.json().catch(() => null));
  if (!data.success) return error("Missing item.");
  if (!(await (await db()).store.deleteItem(user.id, data.data.id)))
    return error("Item not found.", 404);
  return Response.json({ ok: true });
}
