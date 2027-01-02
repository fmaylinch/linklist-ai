import { readFileSync } from "node:fs";
import { join } from "node:path";
import { version } from "../../package.json";

export const dynamic = "force-dynamic";

function buildId() {
  try {
    return readFileSync(join(process.cwd(), ".next/BUILD_ID"), "utf8").trim();
  } catch {
    return version;
  }
}

export function GET() {
  const body = readFileSync(join(process.cwd(), "lib/sw.js"), "utf8")
    .replaceAll("__VERSION__", version)
    .replaceAll("__BUILD__", buildId());
  return new Response(body, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-cache",
      "Service-Worker-Allowed": "/",
    },
  });
}
