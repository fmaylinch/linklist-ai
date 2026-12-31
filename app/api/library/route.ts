import { configured, identity, db } from "../../../lib/server";
export async function GET(req: Request) {
  const user = await identity(req);
  return Response.json(
    user
      ? {
          user: { id: user.id, name: user.name, email: user.email },
          library: await (await db()).store.read(user.id),
        }
      : { user: null, configured: configured() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
