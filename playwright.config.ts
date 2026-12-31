import { defineConfig } from "@playwright/test";
const baseURL = "http://localhost:3100";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 40000,
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: "npm run start -- -p 3100",
    url: baseURL,
    env: {
      BETTER_AUTH_URL: baseURL,
      DATABASE_URL: process.env.LINKLIST_TEST_DB || "",
      ...(process.env.LINKLIST_TEST_DB
        ? {
            // Postgres needs a secret; SQLite generates one under LINKLIST_LOCAL_DIR.
            BETTER_AUTH_SECRET:
              process.env.BETTER_AUTH_SECRET || "playwright-test-secret",
          }
        : {}),
      VERCEL: "",
      LINKLIST_LOCAL_DIR: ".local/test",
    },
  },
});
