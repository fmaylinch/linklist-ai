import { z } from "zod";
import { identity, db, error, jsonRequest } from "../../../lib/server";
import { tagSchema } from "../../../lib/model";

export async function PUT(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await identity(req);
  if (!user) return error("Sign in again to save changes.", 401);
  const data = z
    .object({
      tag: tagSchema,
      old: tagSchema.shape.name.optional(),
    })
    .safeParse(await req.json().catch(() => null));
  if (!data.success)
    return error("Check the tag name, icon and color.");
  if (
    !(await (await db()).store.upsertTag(
      user.id,
      data.data.tag,
      data.data.old,
    ))
  )
    return error(
      data.data.old
        ? "That tag is missing or the new name is already used."
        : "A tag with that name already exists.",
    );
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await identity(req);
  if (!user) return error("Sign in again to save changes.", 401);
  const data = z
    .object({ name: tagSchema.shape.name })
    .safeParse(await req.json().catch(() => null));
  if (!data.success) return error("Missing tag.");
  if (!(await (await db()).store.removeTag(user.id, data.data.name)))
    return error("Tag not found.", 404);
  return Response.json({ ok: true });
}
