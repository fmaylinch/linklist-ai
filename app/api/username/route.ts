import { usernameError, validUsername } from "../../../lib/handles";
import { db, error, sessionUser } from "../../../lib/server";

export async function GET(req: Request) {
  const user = await sessionUser(req);
  if (!user) return error("Sign in to check a username.", 401);
  const raw = new URL(req.url).searchParams.get("username") ?? "";
  const problem = usernameError(raw);
  if (problem)
    return Response.json(
      { available: false, message: problem },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  const username = validUsername(raw)!;
  const available = await (await db()).store.usernameAvailable(
    username,
    user.id,
  );
  return Response.json(
    {
      available,
      username,
      message: available ? "" : "That username is taken.",
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
