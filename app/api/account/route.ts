import { displayName } from "../../../lib/display-name";
import { db, error, jsonRequest, sessionUser } from "../../../lib/server";

export async function POST(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await sessionUser(req);
  if (!user) return error("Sign in to change your account.", 401);
  const body = await req.json().catch(() => null);
  if (body && "username" in body) {
    try {
      const username = await (await db()).store.setUsername(
        user.id,
        String(body.username ?? ""),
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
  const name = displayName(body?.name);
  if (!name) return error("Enter a name of 1 to 60 characters.");
  try {
    const { auth } = await db();
    await auth.api.updateUser({
      body: { name },
      headers: req.headers,
    });
  } catch {
    return error("Could not save your name. Please try again.");
  }
  return Response.json(
    { name },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
