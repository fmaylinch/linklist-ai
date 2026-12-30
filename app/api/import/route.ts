import { scrape } from "../../../lib/import";
import { error, identity, jsonRequest } from "../../../lib/server";
export async function POST(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  if (!(await identity(req))) return error("Sign in to import metadata.", 401);
  try {
    const { url } = await req.json();
    if (typeof url === "string" && url.length <= 2048)
      return Response.json(await scrape(url));
  } catch {}
  return error(
    "Couldn’t read this page. You can still add the details manually.",
    422,
  );
}
