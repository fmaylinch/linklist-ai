import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { sample } from "../lib/demo";

test("show only verified snapshots, refresh stale data and recover from an account switch", async ({
  page,
  baseURL,
}) => {
  const api = page.request;
  async function createAccount() {
    const response = await api.post("/api/auth/sign-up/email", {
      headers: { origin: baseURL! },
      data: {
        name: "reader-" + randomUUID().slice(0, 8),
        email: randomUUID() + "@example.com",
        password: randomUUID(),
      },
    });
    expect(response.ok()).toBe(true);
    return (await response.json()).user.id;
  }
  const owner = await createAccount();
  const library = sample();
  library.items[0].id = randomUUID();
  const update = async () => {
    const result = await api.put("/api/items", {
      data: library.items[0],
    });
    expect(result.ok()).toBe(true);
  };
  await update();
  await page.goto("/");
  await expect(page.locator("article")).toHaveCount(1);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("library-cached")))
    .toBe("1");
  await page.getByLabel("List view").click();
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/library")) requests.push(r.url());
  });
  const sync = page.waitForResponse("**/api/library?sync=1");
  const summary = page.waitForResponse("**/api/library?summary=1");
  await page.reload();
  await expect(page.locator(".rows article")).toHaveCount(1);
  expect(await (await summary).json()).toEqual({
    user: expect.objectContaining({ id: owner }),
  });
  expect(await (await sync).json()).toEqual({
    user: expect.objectContaining({ id: owner }),
    revision: expect.any(String),
  });
  expect(requests).toHaveLength(2);
  library.items[0].title = "Updated elsewhere";
  await update();
  const gate = Promise.withResolvers<void>();
  await page.route("**/api/library?sync=1", async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("article").first()).toContainText(
    "See You in the Dark",
  );
  gate.resolve();
  await expect(page.locator("article").first()).toContainText(
    "Updated elsewhere",
  );
  await page.unroute("**/api/library?sync=1");
  await page.context().clearCookies();
  await createAccount();
  const second = Promise.withResolvers<void>();
  await page.route("**/api/library?sync=1", async (route) => {
    await second.promise;
    await route.continue();
  });
  const full = page.waitForRequest("**/api/library?sync=1");
  await page.reload({ waitUntil: "domcontentloaded" });
  await full;
  await expect(page.locator(".skeleton .face").first()).toHaveCSS(
    "aspect-ratio",
    "3 / 2",
  );
  await expect(page.locator("article")).toHaveCount(0);
  second.resolve();
  await expect(page.getByText("Your library is empty")).toBeVisible();
});

test("mobile placeholders match the grid and text is usable before covers arrive", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.addInitScript(() => sessionStorage.setItem("demo", "1"));
  const data = Promise.withResolvers<void>(),
    art = Promise.withResolvers<void>();
  await page.route("**/api/library?sync=1", async (route) => {
    await data.promise;
    await route.continue();
  });
  await page.route("**/covers/*", async (route) => {
    await art.promise;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const face = page.locator(".skeleton .face").first();
  await expect(face).toBeVisible();
  await expect(page.locator(".skeleton .cards")).toHaveCSS(
    "animation-name",
    "none",
  );
  const rect = await face.boundingBox();
  await page.screenshot({ path: "test-results/loading.png" });
  data.resolve();
  const card = page.locator("article").first();
  await expect(card).toContainText("See You in the Dark");
  const loaded = await card.locator(".face").boundingBox();
  expect(loaded!.y).toBeCloseTo(rect!.y, 0);
  expect(loaded!.width).toBe(rect!.width);
  await expect(card.locator("img")).toHaveCSS("opacity", "0");
  await expect(card.locator("img")).toHaveAttribute("loading", "eager");
  await expect(page.locator("article img").last()).toHaveAttribute(
    "loading",
    "lazy",
  );
  art.resolve();
  await expect(card.locator("img")).toHaveCSS("opacity", "1");
});
