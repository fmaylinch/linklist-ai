import { configured, db, error } from "../../../../lib/server";
async function handler(request: Request) {
  if (!configured())
    return error(
      "Connect a database and set BETTER_AUTH_SECRET on the server to enable accounts.",
      503,
    );
  return (await db()).auth.handler(request);
}
export { handler as GET, handler as POST };
