import { finalizeImport, scrape } from "../../../lib/import";
import { db, error, identity, jsonRequest } from "../../../lib/server";

export async function POST(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await identity(req);
  if (!user) return error("Sign in to import metadata.", 401);
  try {
    const { url } = await req.json();
    if (typeof url === "string" && url.length <= 2048) {
      const meta = await scrape(url);
      const names = await (await db()).store.ownerTagNames(user.id);
      return Response.json(finalizeImport(meta, names));
    }
  } catch {}
  return error(
    "Couldn’t read this page. You can still add the details manually.",
    422,
  );
}
