import { createHash } from "node:crypto";
import { configured, identity, db } from "../../../lib/server";

export async function GET(req: Request) {
  const account = await identity(req);
  const headers = { "Cache-Control": "private, no-store" };
  const profile = account
    ? await (await db()).store.userProfile(account.id)
    : null;
  if (!profile)
    return Response.json({ user: null, configured: configured() }, { headers });

  const user = {
    id: profile.id,
    email: profile.email,
    username: profile.username,
  };
  const params = new URL(req.url).searchParams;
  if (params.get("summary") === "1")
    return Response.json({ user }, { headers });

  const library = await (await db()).store.read(user.id);
  if (params.get("sync") !== "1")
    return Response.json({ user, library }, { headers });

  // Include all item, tag and filter changes, including edits made via the API.
  const revision = createHash("sha256")
    .update(JSON.stringify([user.id, library]))
    .digest("base64url");
  return Response.json(
    req.headers.get("X-Library-Revision") === revision
      ? { user, revision }
      : { user, revision, library },
    { headers },
  );
}
