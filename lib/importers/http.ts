import { lookup } from "node:dns/promises";
import { get as http, Agent as HttpAgent } from "node:http";
import { get as https, Agent as HttpsAgent } from "node:https";
import ipaddr from "ipaddr.js";

export function publicIP(address: string) {
  const ip = ipaddr.process(address);
  return (
    ip.range() === "unicast" &&
    (ip.kind() === "ipv4" || (ip.toByteArray()[0] & 224) === 32)
  );
}
export async function readPage(url: URL, signal: AbortSignal, json = false) {
  for (let redirects = 0; redirects <= 4; redirects++) {
    if (
      !/^https?:$/.test(url.protocol) ||
      url.port ||
      url.username ||
      url.password
    )
      throw Error();
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const records = await lookup(host, { all: true });
    if (!records.length || !records.every((r) => publicIP(r.address)))
      throw Error();
    // Pin a validated DNS result to the connection. Recheck every redirect.
    const ip = records.find((r) => r.family === 4) ?? records[0];
    const res = await new Promise<import("node:http").IncomingMessage>(
      (resolve, reject) => {
        const get = url.protocol === "https:" ? https : http;
        const Agent = url.protocol === "https:" ? HttpsAgent : HttpAgent;
        // Explicit opt-in only for an egress proxy which enforces public destinations.
        const proxy =
          process.env.LINKLIST_TRUST_PROXY === "1" &&
          !!process.env.HTTPS_PROXY &&
          !!process.env.HTTP_PROXY;
        const agent = proxy
          ? new Agent({ proxyEnv: process.env, keepAlive: false })
          : false;
        get(
          url,
          {
            signal,
            agent,
            family: ip.family,
            lookup: proxy
              ? undefined
              : (_hostname, _opts, cb) => cb(null, ip.address, ip.family),
            headers: {
              "User-Agent": "Linklist/1.0 (metadata preview)",
              Accept: json
                ? "application/json"
                : "text/html, application/xhtml+xml",
            },
          },
          resolve,
        ).on("error", reject);
      },
    );
    if (
      [301, 302, 303, 307, 308].includes(res.statusCode!) &&
      res.headers.location
    ) {
      res.destroy();
      url = new URL(res.headers.location, url);
      continue;
    }
    const type = json
      ? /^application\/json\b/i
      : /^(text\/html|application\/xhtml\+xml)\b/i;
    if (
      res.statusCode !== 200 ||
      !type.test(res.headers["content-type"] ?? "")
    ) {
      res.destroy();
      throw Error();
    }
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const buf of res) {
      size += buf.length;
      if (size > 2_000_000) throw Error();
      chunks.push(buf);
    }
    return { body: Buffer.concat(chunks).toString("utf8"), url: url.href };
  }
  throw Error();
}
