import { test, expect } from "@playwright/test";

test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 390, height: 844 },
});

test("tag taps keep search active even when the query matches a saved filter", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Explore demo").tap();
  const search = page.getByRole("textbox", {
    name: "Filter by keyword or tag",
  });
  const film = page.getByRole("button", {
    name: "Tag filter film",
    exact: true,
  });
  const saved = page.getByRole("toolbar", { name: "Saved filters" });
  await expect(saved).toBeVisible();
  await search.tap();

  // A touch in the gutter can be retargeted to a neighboring button.
  const music = await page
    .getByRole("button", { name: "Tag filter music" })
    .boundingBox();
  const next = await film.boundingBox();
  const gap = (music!.x + music!.width + next!.x) / 2;
  await page.touchscreen.tap(gap, next!.y + next!.height / 2);
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(film).toBeVisible();
  await expect(page.locator("article")).toHaveCount(6);

  await film.tap();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue(".film");
  await expect(film).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("article")).toHaveCount(2);
  await film.tap();
  await expect(search).toHaveValue("");
  await expect(film).toHaveAttribute("aria-pressed", "false");
  await film.tap();
  await page.locator(".mobile.heading h1").tap();
  await expect(saved).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Saved filter Movie night" }),
  ).toHaveAttribute("aria-pressed", "true");
});
