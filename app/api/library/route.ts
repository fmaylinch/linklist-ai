import { z } from "zod";
import {
  configured,
  identity,
  db,
  error,
  jsonRequest,
} from "../../../lib/server";
import { librarySchema } from "../../../lib/model";
export async function GET(req: Request) {
  const user = await identity(req);
  return Response.json(
    user
      ? {
          user: { id: user.id, name: user.name, email: user.email },
          ...(await (await db()).read(user.id)),
        }
      : { user: null, configured: configured() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function PUT(req: Request) {
  if (!jsonRequest(req)) return error("Invalid request");
  const user = await identity(req);
  if (!user) return error("Sign in again to save changes.", 401);
  const data = z
    .object({
      version: z.number().int().nonnegative(),
      owner: z.literal(user.id),
      library: librarySchema,
    })
    .safeParse(await req.json().catch(() => null));
  if (!data.success)
    return error(
      "Check your fields, links and tags. One or more values are invalid.",
    );
  const { version, library } = data.data;
  if (!(await (await db()).save(user.id, version, library)))
    return error(
      "Your library changed on another device. Reload before saving.",
      409,
    );
  return Response.json({ version: version + 1 });
}
