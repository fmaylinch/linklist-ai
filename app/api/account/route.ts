import { displayName } from "../../../lib/display-name";
import { db, error, jsonRequest, sessionUser } from "../../../lib/server";

export async function POST(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await sessionUser(req);
  if (!user) return error("Sign in to change your name.", 401);
  const name = displayName((await req.json().catch(() => null))?.name);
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
