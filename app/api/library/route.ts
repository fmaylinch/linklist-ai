import { configured, identity, db } from "../../../lib/server";
export async function GET(req: Request) {
  const user = await identity(req);
  const profile = user
    ? await (await db()).store.userProfile(user.id)
    : null;
  return Response.json(
    profile
      ? {
          user: {
            id: profile.id,
            name: profile.name,
            email: profile.email,
            username: profile.username,
          },
          library: await (await db()).store.read(profile.id),
        }
      : { user: null, configured: configured() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
