import { z } from "zod";
import { db, error, jsonRequest, sessionUser } from "../../../lib/server";

export async function GET(req: Request) {
  const user = await sessionUser(req);
  if (!user) return error("Sign in to manage API tokens.", 401);
  const tokens = await (await db()).store.listApiTokens(user.id);
  return Response.json(
    { tokens },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await sessionUser(req);
  if (!user) return error("Sign in to manage API tokens.", 401);
  const data = z
    .object({
      name: z.string().trim().min(1).max(64),
    })
    .safeParse(await req.json().catch(() => null));
  if (!data.success) return error("Enter a name for this token.");
  const created = await (await db()).store.createApiToken(
    user.id,
    data.data.name,
  );
  return Response.json(created);
}

export async function DELETE(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await sessionUser(req);
  if (!user) return error("Sign in to manage API tokens.", 401);
  const data = z
    .object({ id: z.uuid() })
    .safeParse(await req.json().catch(() => null));
  if (!data.success) return error("Missing token.");
  if (!(await (await db()).store.revokeApiToken(user.id, data.data.id)))
    return error("Token not found.", 404);
  return Response.json({ ok: true });
}
