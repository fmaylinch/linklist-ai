import { usernameError, validUsername } from "../../../lib/handles";
import { configured, db, error, sessionUser } from "../../../lib/server";

export async function GET(req: Request) {
  if (!configured())
    return error("Connect a database to check a username.", 503);
  const user = await sessionUser(req);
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
    user?.id,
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
