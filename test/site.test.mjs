import test from "node:test";
import assert from "node:assert/strict";
import { siteUrl } from "../lib/site.ts";

test("site URL prefers BETTER_AUTH_URL, then the Vercel production host", () => {
  const previous = {
    auth: process.env.BETTER_AUTH_URL,
    production: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  };
  try {
    process.env.BETTER_AUTH_URL = "https://may-links.vercel.app";
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "other.example";
    assert.equal(siteUrl().href, "https://may-links.vercel.app/");
    delete process.env.BETTER_AUTH_URL;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "may-links.vercel.app";
    assert.equal(siteUrl().href, "https://may-links.vercel.app/");
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    assert.equal(siteUrl().href, "https://may-links.vercel.app/");
  } finally {
    if (previous.auth === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previous.auth;
    if (previous.production === undefined)
      delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    else process.env.VERCEL_PROJECT_PRODUCTION_URL = previous.production;
  }
});
