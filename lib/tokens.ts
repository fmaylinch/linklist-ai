import { createHash, randomBytes } from "node:crypto";

export const tokenPrefix = "ll_";

export function mintToken() {
  return tokenPrefix + randomBytes(24).toString("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function bearerToken(header: string | null) {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(\S+)$/i);
  if (!match) return null;
  const token = match[1];
  return token.startsWith(tokenPrefix) ? token : null;
}
