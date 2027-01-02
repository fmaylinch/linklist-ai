import { db, error, jsonRequest, sessionUser } from "../../../lib/server";

export async function POST(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await sessionUser(req);
  if (!user) return error("Sign in to change your account.", 401);
  const body = await req.json().catch(() => null);
  try {
    const username = await (await db()).store.setUsername(
      user.id,
      String(body?.username ?? ""),
    );
    return Response.json(
      { username },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return error(
      err instanceof Error ? err.message : "Could not save your username.",
    );
  }
}
