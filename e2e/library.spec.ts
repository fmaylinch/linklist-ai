import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import manifest from "../package.json" with { type: "json" };
const { version } = manifest;

test("guest library, motion, filtering, custom tags and offline reload", async ({
  page,
  context,
}) => {
  page.on("pageerror", (err) => console.error(err));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page).toHaveTitle("MayLinks");
  await expect(page.locator(".authBox .brand")).toContainText("MayLinks");
  await expect(page.locator(".authBox .brand small")).toHaveText("v" + version);
  await page.screenshot({ path: "test-results/sign-in.png" });
  await page.getByText("Explore demo").click();
  await expect(page.locator("article")).toHaveCount(6);
  await expect(page.getByRole("heading", { name: "All items" })).toBeVisible();
  await expect(page.locator(".heading.desktop .headingLine > span")).toHaveText("6");
  await expect(page.locator("aside .brand")).toContainText("MayLinks");
  await expect(page.locator("aside .brand small")).toHaveText("v" + version);
  await expect(page.locator("aside a.brand")).toHaveAttribute("href", "/");
  await expect(page.locator("aside a.brand")).not.toHaveAttribute("target", "_blank");
  await expect(page.locator("aside a.brand")).toHaveCSS("text-decoration-line", "none");
  await expect(page.getByRole("button", { name: /favorite/i })).toHaveCount(0);
  await page.screenshot({ path: "test-results/library.png", fullPage: true });
  await page.getByText("In Rainbows", { exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Spotify");
  await expect(page.getByRole("button", { name: /favorite/i })).toHaveCount(0);
  await expect(page.getByRole("meter")).toHaveCount(0);
  await expect(page.locator(".itemRecommended")).toHaveCount(0);
  await page.waitForTimeout(600);
  await page.screenshot({ path: "test-results/detail.png" });
  await page.getByRole("button", { name: "Back to items" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const input = page.getByPlaceholder("e.g. word or .tag");
  await input.fill("vinyl");
  await expect(page.locator("article")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "No matching items" })).toBeVisible();
  await expect(page.locator(".searchTips li")).toHaveText([
    "Space means and: .tv .film needs both tags.",
    "Use or or | for alternatives: .film or .tv.",
    "Long-press a tag chip to add it as an OR option.",
    ".tag matches a tag. Plain words search any other field.",
  ]);
  await expect(page.locator(".searchTips")).toHaveCSS("text-align", "center");
  await expect(page.locator(".searchTips code")).toHaveText([
    ".tv .film",
    "or",
    "|",
    ".film or .tv",
    ".tag",
  ]);
  await page.screenshot({ path: "test-results/search-tips.png" });
  await input.fill(".vinyl");
  await expect(page.locator("article")).toHaveCount(1);
  await input.fill("Title");
  await expect(page.locator("article")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Items", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".heading.desktop .headingLine > span")).toHaveText("0/6");
  await input.fill("soft cult .music .cd");
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator(".heading.desktop .headingLine > span")).toHaveText("1/6");
  await page.getByRole("button", { name: "Edit cd", exact: true }).click();
  await page.getByLabel("Tag name").fill("disc");
  await page.getByRole("button", { name: "Star", exact: true }).click();
  await page.getByRole("button", { name: "Save tag" }).click();
  await expect(input).toHaveValue("soft cult .music .disc");
  await page.getByRole("button", { name: "Clear filter" }).click();
  await input.fill("soft cult .music .disc");
  await page.getByRole("button", { name: "Save filter" }).click();
  const save = page.getByRole("dialog");
  await expect(save.getByText("Saved filters support tags only")).toBeVisible();
  await expect(save.getByLabel("Filter")).toHaveAttribute("aria-invalid", "true");
  await expect(save.getByLabel("Filter")).toHaveAttribute(
    "aria-describedby",
    "filter-query-hint",
  );
  await expect(save.locator("#filter-query-hint")).toHaveCSS(
    "color",
    "rgb(224, 86, 98)",
  );
  await expect(save.getByLabel("Filter")).toHaveCSS(
    "border-top-color",
    "rgb(224, 86, 98)",
  );
  await expect(
    save.getByRole("button", { name: "Save filter", exact: true }),
  ).toBeDisabled();
  await save.getByLabel("Filter").fill("");
  await expect(save.getByLabel("Filter")).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(save.locator("#filter-query-hint")).toHaveCSS(
    "color",
    "rgb(103, 101, 123)",
  );
  await save.getByLabel("Filter").fill(".music .disc");
  await expect(save.getByLabel("Filter")).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(save.locator("#filter-query-hint")).toHaveCount(0);
  await save.getByLabel("Name", { exact: true }).fill("Discs");
  await save.getByRole("button", { name: "Save filter", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Discs", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Manage filter" }).click();
  const manage = page.getByRole("dialog");
  await manage.getByLabel("Filter").fill(".film | .tv text");
  await expect(manage.getByLabel("Filter")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(
    manage.getByRole("button", { name: "Save filter", exact: true }),
  ).toBeDisabled();
  await manage.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Clear filter" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(500);
  await expect(page.locator("header .brand")).toContainText("MayLinks");
  await expect(page.locator("header .brand small")).toBeVisible();
  await expect(page.locator("header a.brand")).toHaveAttribute("href", "/");
  await expect(page.locator("header a.brand")).toHaveCSS("text-decoration-line", "none");
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const sw = await page.request.get("/sw.js");
  expect(sw.ok()).toBeTruthy();
  expect(await sw.text()).toContain("linklist-shell-" + version + "-");
  expect(await page.evaluate(() => caches.keys())).toEqual([
    expect.stringMatching(new RegExp("^linklist-shell-" + version + "-")),
  ]);
  await page.evaluate(async () => {
    await caches.open("linklist-shell-v1");
    await caches.open("stale-shell");
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.unregister();
  });
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  expect(await page.evaluate(() => caches.keys())).toEqual([
    expect.stringMatching(new RegExp("^linklist-shell-" + version + "-")),
  ]);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("article")).toHaveCount(6);
  await input.fill(".disc");
  await expect(page.locator("article")).toHaveCount(1);
});

test("or keyword and tag-chip long-press build OR groups", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Explore demo").click();
  const input = page.getByPlaceholder("e.g. word or .tag");
  await expect(page.getByRole("toolbar", { name: "Saved filters" })).toBeVisible();
  await input.click();
  await expect(page.getByRole("toolbar", { name: "Tag filters" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Tag filter film" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Tag filter music" }),
  ).toBeVisible();
  expect(
    await page
      .getByRole("toolbar", { name: "Tag filters" })
      .getByRole("button")
      .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label"))),
  ).toEqual([
    "Tag filter music",
    "Tag filter film",
    "Tag filter books",
    "Tag filter design",
    "Tag filter cd",
    "Tag filter sci-fi",
    "Tag filter creativity",
    "Tag filter vinyl",
    "Tag filter drama",
    "Tag filter web",
  ]);
  await input.fill(".film or .music");
  await expect(page.locator("article")).toHaveCount(4);
  await input.fill("Orwell");
  await expect(page.locator("article")).toHaveCount(0);
  await input.fill(".film");
  await expect(page.locator("article")).toHaveCount(2);
  expect(
    await page
      .getByRole("toolbar", { name: "Tag filters" })
      .getByRole("button")
      .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label"))),
  ).toEqual([
    "Tag filter music",
    "Tag filter film",
    "Tag filter books",
    "Tag filter design",
    "Tag filter cd",
    "Tag filter sci-fi",
    "Tag filter creativity",
    "Tag filter vinyl",
    "Tag filter drama",
    "Tag filter web",
  ]);
  const music = page.getByRole("button", { name: "Tag filter music" });
  await expect(music).toBeVisible();
  await expect(music).toHaveClass(/dim/);
  const box = await music.boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(560);
  await expect(music).toHaveClass(/armed/);
  await expect(input).toHaveValue(".film | .music");
  await page.mouse.up();
  await expect(input).toHaveValue(".film | .music");
  await expect(page.locator("article")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Tag filter music" })).toHaveClass(
    /on/,
  );
  await expect(page.getByRole("button", { name: "Tag filter film" })).toHaveClass(
    /on/,
  );
  await expect(page.getByRole("button", { name: "Tag filter film" })).not.toHaveClass(
    /alt/,
  );
  await page.getByRole("button", { name: "Tag filter film" }).click();
  await expect(input).toHaveValue(".film | .music .film");
});

test("saved filter chips sit under search until the input is focused", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Explore demo").click();
  const input = page.getByPlaceholder("e.g. word or .tag");
  const filters = page.getByRole("toolbar", { name: "Saved filters" });
  await expect(filters).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "Tag filters" })).toHaveCount(0);
  expect(
    await filters
      .getByRole("button")
      .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label"))),
  ).toEqual([
    "Saved filter Shoegaze CDs",
    "Saved filter Movie night",
    "Saved filter Design picks",
  ]);
  await page.getByRole("button", { name: "Saved filter Movie night" }).click();
  await expect(input).toHaveValue(".film");
  await expect(
    page.getByRole("button", { name: "Saved filter Movie night" }),
  ).toHaveClass(/on/);
  await expect(page.locator("article")).toHaveCount(2);
  await page.getByRole("button", { name: "Saved filter Movie night" }).click();
  await expect(input).toHaveValue("");
  await expect(filters).toBeVisible();
  await input.click();
  await expect(page.getByRole("toolbar", { name: "Tag filters" })).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "Saved filters" })).toHaveCount(
    0,
  );
  await input.fill(".design");
  await input.blur();
  await expect(filters).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Saved filter Design picks" }),
  ).toHaveClass(/on/);
  await input.click();
  await input.fill("soft");
  await input.blur();
  await expect(page.getByRole("toolbar", { name: "Tag filters" })).toBeVisible();
});

test("sidebar handles reorder tags and keep the chip row in that order", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Explore demo").click();
  await expect(page.getByRole("button", { name: "Reorder music" })).toBeVisible();
  const film = page.getByRole("button", { name: "Reorder film" });
  const music = page.getByRole("button", { name: "Reorder music" });
  const from = await film.boundingBox();
  const to = await music.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, {
    steps: 12,
  });
  await page.mouse.up();
  await page.getByPlaceholder("e.g. word or .tag").click();
  await expect(
    page.getByRole("toolbar", { name: "Tag filters" }).getByRole("button").first(),
  ).toHaveAttribute("aria-label", "Tag filter film");
  await page.getByRole("button", { name: "Edit music", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("tag chip row scrolls sideways and hides with the header", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByText("Explore demo").click();
  await page.getByPlaceholder("e.g. word or .tag").click();
  const bar = page.getByRole("toolbar", { name: "Tag filters" });
  await expect(bar).toBeVisible();
  await expect(bar).toHaveCSS("overflow-x", "auto");
  await expect(bar).toHaveCSS("flex-wrap", "nowrap");
  expect(await bar.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  const music = page.getByRole("button", { name: "Tag filter music" });
  const box = await music.boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 + 40, box!.y + box!.height / 2);
  await page.waitForTimeout(560);
  await page.mouse.up();
  await expect(page.getByPlaceholder("e.g. word or .tag")).toHaveValue(
    "",
  );
  await page.getByPlaceholder("e.g. word or .tag").fill(".film");
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(560);
  await expect(page.getByPlaceholder("e.g. word or .tag")).toHaveValue(
    ".film | .music",
  );
  await page.mouse.move(box!.x + box!.width / 2 + 40, box!.y + box!.height / 2);
  await page.mouse.up();
  await expect(page.getByPlaceholder("e.g. word or .tag")).toHaveValue(
    ".film | .music",
  );
  await page.getByRole("button", { name: "List view" }).click();
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect(page.locator(".searchbar")).toBeVisible();
  await expect(page.locator("header")).not.toBeInViewport();
  await expect(bar).not.toBeInViewport();
});

test("choosing the active sort again reverses it and shows the direction", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Explore demo").click();
  const titles = () =>
    page.locator("article h2").evaluateAll((els) =>
      els.map((el) => el.textContent?.trim()),
    );
  const sortButton = page.getByRole("button", { name: "Sort items" });
  await expect(sortButton.locator(".sortDir svg")).toHaveClass(/lucide-arrow-down/);
  expect(await titles()).toEqual([
    "See You in the Dark",
    "Dune: Part Two",
    "The Creative Act",
    "In Rainbows",
    "Perfect Days",
    "Forms of Light",
  ]);
  await sortButton.click();
  await page.getByRole("option", { name: "Recently added" }).click();
  await expect(sortButton.locator(".sortDir svg")).toHaveClass(/lucide-arrow-up/);
  expect(await titles()).toEqual([
    "Forms of Light",
    "Perfect Days",
    "In Rainbows",
    "The Creative Act",
    "Dune: Part Two",
    "See You in the Dark",
  ]);
  await sortButton.click();
  const activeSort = page.getByRole("option", { name: "Recently added" });
  await expect(activeSort.locator(".sortDir svg")).toHaveClass(
    /lucide-arrow-up/,
  );
  expect((await activeSort.boundingBox())!.height).toBeLessThan(44);
  await page.getByRole("option", { name: "Title" }).click();
  await expect(sortButton.locator(".sortDir svg")).toHaveClass(/lucide-arrow-up/);
  expect(await titles()).toEqual([
    "Dune: Part Two",
    "Forms of Light",
    "In Rainbows",
    "Perfect Days",
    "See You in the Dark",
    "The Creative Act",
  ]);
  await sortButton.click();
  await page.getByRole("option", { name: "Title" }).click();
  await expect(sortButton.locator(".sortDir svg")).toHaveClass(/lucide-arrow-down/);
  expect((await titles())[0]).toBe("The Creative Act");
  await sortButton.click();
  await page.getByRole("option", { name: "Newest date" }).click();
  await expect(sortButton.locator(".sortDir svg")).toHaveClass(/lucide-arrow-down/);
  expect((await titles())[0]).toBe("Dune: Part Two");
  await sortButton.click();
  await page.getByRole("option", { name: "Newest date" }).click();
  await expect(sortButton.locator(".sortDir svg")).toHaveClass(/lucide-arrow-up/);
  expect((await titles()).at(-1)).toBe("Dune: Part Two");
  await sortButton.click();
  await page.getByRole("option", { name: "Shuffle" }).click();
  await expect(sortButton.locator(".sortDir")).toHaveCount(0);
  const shuffled = await titles();
  await sortButton.click();
  await page.getByRole("option", { name: "Shuffle" }).click();
  await expect(sortButton).toHaveText("Shuffle");
  expect(shuffled).toHaveLength(6);
  expect(await titles()).toHaveLength(6);
});

test("shuffle keeps a random order and item dates sit under the description", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Explore demo").click();
  await page.getByRole("button", { name: "Sort items" }).click();
  await expect(page.getByRole("option", { name: "Shuffle" })).toBeVisible();
  await page.getByRole("option", { name: "Shuffle" }).click();
  await expect(page.getByRole("button", { name: "Sort items" })).toHaveText(
    "Shuffle",
  );
  const titles = () =>
    page.locator("article h2").evaluateAll((els) =>
      els.map((el) => el.textContent?.trim()),
    );
  const shuffled = await titles();
  expect(shuffled).toHaveLength(6);
  await page.getByPlaceholder("e.g. word or .tag").fill(".film");
  const films = await titles();
  expect(films).toEqual(shuffled.filter((title) => films.includes(title)));
  await page.getByRole("button", { name: "Clear filter" }).click();
  expect(await titles()).toEqual(shuffled);
  await page.getByRole("button", { name: "Dune: Part Two" }).click();
  await expect(page.locator(".hero .itemDate")).toHaveCount(0);
  await expect(page.locator(".body .desc + .itemDate")).toHaveText("2024-03-01");
});

test("single-column list cards are landscape heroes and open without a date line", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Explore demo").click();
  await page.getByRole("button", { name: "List view" }).click();
  const card = page.locator(".rows article").first();
  const back = page.getByRole("button", { name: "Back to items" });
  const groups: string[] = [];
  await page.exposeFunction("recordGroup", (name: string) => groups.push(name));
  await page.evaluate(() => {
    document.addEventListener("animationstart", (event) => {
      if (event.pseudoElement.startsWith("::view-transition-group(")) {
        (
          window as Window & { recordGroup?: (name: string) => void }
        ).recordGroup?.(event.pseudoElement);
      }
    });
  });
  for (const width of [1240, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const face = card.locator(".face");
    const cover = card.locator(".cover");
    const bounds = await face.boundingBox();
    const art = await cover.boundingBox();
    const title = await card.getByRole("heading").boundingBox();
    expect(bounds!.width).toBeLessThanOrEqual(416);
    expect(art!.width).toBeCloseTo(bounds!.width, 0);
    expect(art!.height / art!.width).toBeCloseTo(2 / 3, 1);
    await expect(cover.locator("img")).toHaveCSS("object-fit", "cover");
    await expect(cover.locator("img")).toHaveCSS("object-position", "50% 8%");
    expect(title!.x).toBeGreaterThanOrEqual(art!.x);
    expect(title!.x).toBeLessThan(art!.x + art!.width / 2);
    groups.length = 0;
    await card.locator(".hit").click();
    await expect(page.locator(".hero")).toHaveCSS(
      "view-transition-name",
      "item-cover",
    );
    await expect(page.locator(".hero .cover img")).toHaveCSS(
      "object-position",
      "50% 8%",
    );
    await expect(page.locator(".hero time")).toHaveCount(0);
    await expect(page.locator(".hero .itemDate")).toHaveCount(0);
    await expect(page.getByRole("dialog")).toContainText("Softcult");
    await expect(page.locator("[data-moving]")).toHaveCount(0);
    await back.click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("[data-moving]")).toHaveCount(0);
    expect(
      groups.filter((name) => name === "::view-transition-group(item-cover)"),
    ).toHaveLength(2);
    expect(await cover.boundingBox()).toEqual(art);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  groups.length = 0;
  await card.locator(".hit").click();
  await back.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(groups).toEqual([]);
});

test("long-press opens the first link and hero tap opens a lightbox", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByText("Explore demo").click();
  const card = page.locator("article").first();
  await expect(card).toHaveCSS("user-select", "none");
  const box = await card.boundingBox();
  const popupPromise = context.waitForEvent("page");
  await page.mouse.move(box!.x + 40, box!.y + 40);
  await page.mouse.down();
  await page.waitForTimeout(560);
  await expect(card).toHaveClass(/armed/);
  await page.mouse.up();
  const popup = await popupPromise;
  await expect(popup).toHaveURL(/softcult\.bandcamp\.com/);
  await popup.close();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  let stray = 0;
  const countPopup = () => {
    stray += 1;
  };
  context.on("page", countPopup);
  await page.mouse.move(box!.x + 40, box!.y + 40);
  await page.mouse.down();
  await page.mouse.move(box!.x + 40, box!.y + 70);
  await page.waitForTimeout(560);
  await page.mouse.up();
  await page.mouse.move(box!.x + 40, box!.y + 40);
  await page.mouse.down();
  await page.waitForTimeout(560);
  await expect(card).toHaveClass(/armed/);
  await page.mouse.move(box!.x + 40, box!.y + 70);
  await expect(card).not.toHaveClass(/armed/);
  await page.mouse.up();
  await page.waitForTimeout(200);
  expect(stray).toBe(0);
  await page.waitForTimeout(200);
  context.off("page", countPopup);
  expect(stray).toBe(0);
  if (await page.getByRole("dialog").count())
    await page.getByRole("button", { name: "Back to items" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await card.locator(".hit").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const hero = page.locator(".hero");
  const art = await hero.boundingBox();
  await expect(hero.locator(".cover img")).toHaveCSS(
    "object-position",
    "50% 8%",
  );
  await page.mouse.move(art!.x + art!.width / 2, art!.y + 40);
  await page.mouse.down();
  await page.mouse.move(art!.x + art!.width / 2, art!.y + 160);
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await card.locator(".hit").click();
  await page.locator(".hero .cover").click();
  const lightbox = page.locator(".lightbox");
  await expect(lightbox).toBeVisible();
  await expect(lightbox.locator("img")).toHaveCSS("object-fit", "contain");
  await page.screenshot({ path: "test-results/lightbox.png" });
  await page.getByRole("button", { name: "Close image" }).click();
  await expect(lightbox).toHaveCount(0);
  await expect(page.getByRole("dialog")).toBeVisible();

  await page.locator(".hero .cover").click();
  await expect(page.locator(".lightbox")).toBeVisible();
  await page.locator(".lightbox").click({ position: { x: 8, y: 8 } });
  await expect(page.locator(".lightbox")).toHaveCount(0);

  await page.locator(".hero .cover").click();
  const view = page.locator(".lightbox");
  const shot = await view.boundingBox();
  await page.mouse.move(shot!.x + shot!.width / 2, shot!.y + 80);
  await page.mouse.down();
  await page.mouse.move(shot!.x + shot!.width / 2, shot!.y + 200);
  await page.mouse.up();
  await expect(page.locator(".lightbox")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("cancel and confirm tag deletion on mobile, keeping items and cleaning up filters", async ({
  page,
}) => {
  await page.setViewportSize({ width: 350, height: 780 });
  await page.goto("/");
  await page.getByText("Explore demo").click();
  const menu = page.getByRole("button", { name: "Open menu" });
  const input = page.getByPlaceholder("e.g. word or .tag");
  await menu.click();
  await page.getByRole("button", { name: "Movie night", exact: true }).click();
  await expect(input).toHaveValue(".film");
  await menu.click();
  await page.getByRole("button", { name: "Edit film", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const remove = dialog.getByRole("button", { name: "Delete tag" });
  await remove.click();
  await expect(dialog).toContainText("2 items and 1 saved filter");
  await expect(dialog).toContainText("1 filter will be empty");
  await page.screenshot({ path: "test-results/delete-tag.png" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog.getByLabel("Tag name")).toHaveValue("film");
  await remove.click();
  await remove.click();
  await expect(dialog).toHaveCount(0);
  await expect(input).toHaveValue("");
  await expect(page.locator("article")).toHaveCount(6);
  await page.reload();
  await menu.click();
  await expect(
    page.getByRole("button", { name: "Movie night", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Saved filter Movie night" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Edit film", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "New tag" }).click();
  await expect(remove).toHaveCount(0);
});

test("private accounts, edits, conflict handling and revocable public links", async ({
  page,
  browser,
}) => {
  const email = randomUUID() + "@example.com";
  const password = randomUUID();
  const signupUsername = "reader-" + randomUUID().slice(0, 8);
  await page.goto("/");
  await page.getByRole("button", { name: /New to MayLinks/ }).click();
  await page.getByLabel("Username", { exact: true }).fill(signupUsername);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.getByText("Your library is empty")).toBeVisible();
  await page.getByPlaceholder("e.g. word or .tag").fill("missing");
  await expect(page.getByRole("heading", { name: "No matching items" })).toBeVisible();
  await expect(page.locator(".searchTips li")).toHaveText([
    "Space means and: .tv .film needs both tags.",
    "Use or or | for alternatives: .film or .tv.",
    ".tag matches a tag. Plain words search any other field.",
  ]);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByText("Your library is empty")).toBeVisible();
  const original = await (await page.request.get("/api/library")).json();
  if (process.env.LIVE_IMPORT) {
    const result = await page.request.post("/api/import", {
      data: { url: "https://example.com" },
    });
    expect((await result.json()).title).toBe("Example Domain");
  }
  if (process.env.LIVE_MOVIES) {
    test.slow();
    for (const url of [
      "https://m.filmaffinity.com/uk/film119235.html",
      "https://letterboxd.com/film/wildwood-2026/",
      "https://m.imdb.com/title/tt2056785/",
    ]) {
      const result = await page.request.post("/api/import", { data: { url } });
      expect(await result.json(), url).toMatchObject({
        title: "Wildwood",
        author: "Travis Knight",
        date: expect.stringMatching(/^2026/),
        image: expect.stringMatching(/^https:/),
        description: expect.stringMatching(/Prue/),
        tags: ["film"],
      });
    }
  }
  await page.getByText("Add link", { exact: true }).click();
  await page
    .getByLabel("Link", { exact: true })
    .fill("https://example.com/album");
  await page.getByText("Enter details manually").click();
  await page.getByLabel("Title", { exact: true }).fill("Album");
  await page.getByLabel("Tags", { exact: true }).fill("music, cd");
  await page.getByLabel("Date", { exact: true }).fill("1999-02-29");
  await page.getByText("Save item", { exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("valid date");
  await page.getByLabel("Date", { exact: true }).fill("1999-02-18");
  await page.getByLabel("Recommended by").fill("Zelda Quinn");
  await page.getByText("Save item", { exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article")).not.toContainText("1999");
  await expect(page.locator("article")).not.toContainText("Zelda");
  await page.getByRole("button", { name: "List view" }).click();
  await expect(page.locator("article")).not.toContainText("1999");
  await expect(page.locator("article")).not.toContainText("Zelda");
  await page.getByPlaceholder("e.g. word or .tag").fill("r:zelda");
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByPlaceholder("e.g. word or .tag").fill("r:nobody");
  await expect(page.locator("article")).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filter", exact: true }).click();
  await page.getByRole("button", { name: "Album", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Album");
  await expect(page.locator(".hero .itemDate")).toHaveCount(0);
  await expect(page.locator(".body .itemDate")).toHaveText("1999-02-18");
  await expect(page.locator(".body .desc + .itemDate")).toHaveText("1999-02-18");
  await expect(page.locator(".body .itemRecommended")).toHaveText(
    "Recommended by Zelda Quinn",
  );
  await page.getByRole("button", { name: "Edit item" }).click();
  const fields = page.getByRole("dialog").locator("label");
  await expect(fields.filter({ hasText: "Description" })).toBeVisible();
  expect(
    await fields.evaluateAll((els) =>
      els.map((el) => el.childNodes[0]?.textContent?.trim()),
    ),
  ).toEqual(
    expect.arrayContaining(["Description", "Date", "Recommended by"]),
  );
  const labels = await fields.evaluateAll((els) =>
    els.map((el) => el.childNodes[0]?.textContent?.trim()),
  );
  expect(labels.indexOf("Date")).toBe(labels.indexOf("Description") + 1);
  expect(labels.indexOf("Recommended by")).toBe(labels.indexOf("Date") + 1);
  await expect(page.getByLabel("Recommended by")).toHaveValue("Zelda Quinn");
  await page.route("**/api/import", (route) =>
    route.fulfill({
      json: {
        title: "Other title",
        date: "1998",
        author: "Artist",
        tags: ["cd", "rock"],
        description: "Studio album",
        image: "",
      },
    }),
  );
  await page.getByRole("button", { name: "Fill missing details" }).click();
  await expect(page.getByLabel("Author, artist or director")).toHaveValue(
    "Artist",
  );
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Album");
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
    "1999-02-18",
  );
  await expect(page.getByLabel("Tags", { exact: true })).toHaveValue(
    "music, cd, rock",
  );
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const saved = await (await page.request.get("/api/library")).json();
  expect(saved.library.items).toHaveLength(1);
  // Last-write-wins per item: a second save of the same card succeeds.
  const rewrite = await page.request.put("/api/items", {
    data: { ...saved.library.items[0], title: "Album" },
  });
  expect(rewrite.ok()).toBe(true);
  await page
    .getByPlaceholder("e.g. word or .tag")
    .fill("1999-02 .music");
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByPlaceholder("e.g. word or .tag").fill(".music");
  await page.getByRole("button", { name: "Save filter" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("Albums");
  await dialog.getByLabel("Filter").fill("1999-02 .music");
  await expect(dialog.getByText("Saved filters support tags only")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Save filter", exact: true }),
  ).toBeDisabled();
  await dialog.getByLabel("Filter").fill(".music");
  await dialog.getByText("Public link").click();
  await dialog.getByText("Save and share").click();
  expect(
    (
      await page.request.put("/api/filters", {
        data: {
          id: randomUUID(),
          name: "Words",
          query: "album .music",
          shared: false,
        },
      })
    ).status(),
  ).toBe(400);
  const filterId = randomUUID();
  const painted = await page.request.put("/api/filters", {
    data: {
      id: filterId,
      name: "Iconic",
      query: ".music",
      shared: false,
      icon: "Music",
      color: "#a78bfa",
    },
  });
  expect(painted.ok()).toBe(true);
  expect(await painted.json()).toMatchObject({
    id: filterId,
    name: "Iconic",
    query: ".music",
    icon: "Music",
    color: "#a78bfa",
  });
  const paintedLib = await (await page.request.get("/api/library")).json();
  expect(paintedLib.library.filters).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: filterId,
        icon: "Music",
        color: "#a78bfa",
      }),
    ]),
  );
  const url = await dialog.getByLabel("Public URL").inputValue();
  const libraryNow = await (await page.request.get("/api/library")).json();
  const username = libraryNow.user.username as string;
  expect(username).toBe(signupUsername);
  expect(libraryNow.user.name).toBeUndefined();
  expect(url).toContain("/u/" + username + "/music");
  const albums = libraryNow.library.filters.find(
    (filter: { name: string }) => filter.name === "Albums",
  );
  expect(albums.slug).toBe("music");
  expect(albums.shared).toBe(true);
  const publicApi = await page.request.get(
    "/api/u/" + username + "/music",
  );
  expect(publicApi.ok()).toBe(true);
  expect(await publicApi.json()).toMatchObject({ name: "Albums" });
  const sharedHtml = await (await page.request.get(url)).text();
  expect(sharedHtml).toContain("<title>Albums · " + username + "</title>");
  expect(sharedHtml).toContain(
    'property="og:title" content="Albums · ' + username + '"',
  );
  expect(sharedHtml).toContain(
    'property="og:description" content="' +
      username +
      '&#x27;s shared list on MayLinks · 1 item"',
  );
  expect(sharedHtml).toContain(
    'name="twitter:title" content="Albums · ' + username + '"',
  );
  expect(sharedHtml).toMatch(
    /property="og:image" content="https?:\/\/[^"]+\/opengraph-image/,
  );
  expect(sharedHtml).not.toContain("/share/");
  expect(sharedHtml).toContain('name="twitter:card" content="summary_large_image"');
  expect(sharedHtml).not.toContain(email);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(
    page.getByRole("button", { name: "Account and appearance" }),
  ).toHaveText(username.slice(0, 2).toUpperCase());
  await page.getByRole("button", { name: "Account and appearance" }).click();
  const account = page.getByRole("dialog");
  await expect(account.getByLabel("Name", { exact: true })).toHaveCount(0);
  await expect(account.getByLabel("Username", { exact: true })).toHaveValue(
    username,
  );
  await account.getByLabel("Username", { exact: true }).fill("admin");
  await expect(account.getByRole("alert")).toContainText(
    "That username is reserved.",
  );
  const renamed = username + "-" + randomUUID().slice(0, 8);
  await account.getByLabel("Username", { exact: true }).fill(renamed);
  await expect(account.getByRole("status")).toContainText(
    "Username available.",
  );
  await account.getByRole("button", { name: "Save", exact: true }).click();
  await expect(account.getByRole("status")).toContainText("Username saved.");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/settings-username.png" });
  await account.getByRole("button", { name: "Close" }).click();
  await expect(
    page.getByRole("button", { name: "Account and appearance" }),
  ).toHaveText(renamed.slice(0, 2).toUpperCase());
  const renamedHtml = await (await page.request.get(url)).text();
  expect(renamedHtml).toContain("<title>MayLinks</title>");
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/u/" + renamed);
  await expect(page.getByRole("heading", { name: "@" + renamed })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ferran" })).toHaveCount(0);
  const albumsLink = page.getByRole("link", { name: /Albums/ });
  await expect(albumsLink).toContainText("1 item");
  await expect(albumsLink).toHaveAttribute("target", "_blank");
  await expect(albumsLink).toHaveAttribute("rel", "noopener");
  await page.screenshot({ path: "test-results/profile.png" });
  const profileHtml = await (
    await page.request.get("/u/" + renamed)
  ).text();
  expect(profileHtml).toContain(
    "<title>@" + renamed + " · MayLinks</title>",
  );
  expect(profileHtml).toContain(
    renamed + "&#x27;s public lists on MayLinks · 1 list",
  );
  const listPopup = page.waitForEvent("popup");
  await albumsLink.click();
  const listPage = await listPopup;
  await expect(listPage).toHaveURL(new RegExp("/u/" + renamed + "/music$"));
  await expect(listPage.locator("article")).toHaveCount(1);
  await listPage.screenshot({ path: "test-results/public-list.png" });
  await listPage.close();
  await expect(page).toHaveURL(new RegExp("/u/" + renamed + "$"));
  await page.goto("/");
  await expect(page.getByText("Album", { exact: true })).toBeVisible();
  const readable = new URL(url);
  readable.pathname = "/u/" + renamed + "/music";
  await page.getByRole("button", { name: "Manage Albums" }).click();
  await expect(dialog.getByLabel("Public URL")).toHaveValue(readable.href);
  await expect(page.locator(".shareByline")).toHaveCount(0);
  const visitor = await browser.newPage();
  await visitor.goto(readable.href);
  await expect(visitor.locator("aside a.brand")).toHaveAttribute("href", "/");
  await expect(visitor.locator("aside a.brand")).toHaveCSS(
    "text-decoration-line",
    "none",
  );
  const byline = visitor.locator(".heading.desktop .shareByline");
  await expect(byline).toHaveText("Shared by @" + renamed);
  await expect(byline.locator("a")).toHaveCount(1);
  const profileLink = byline.getByRole("link", { name: "@" + renamed });
  await expect(profileLink).toBeVisible();
  await expect(profileLink).toHaveAttribute("href", "/u/" + renamed);
  await expect(profileLink).toHaveAttribute("target", "_blank");
  await expect(profileLink).toHaveAttribute("rel", "noopener");
  await expect(profileLink).toHaveCSS("text-decoration-line", "underline");
  await expect(visitor.locator("article")).toHaveCount(1);
  await expect(visitor.locator(".cards")).not.toHaveClass(/rows/);
  await visitor.getByRole("button", { name: "List view" }).click();
  await visitor.reload();
  await expect(visitor.locator("article")).toHaveCount(1);
  await expect(visitor.locator(".cards")).toHaveClass(/rows/);
  await expect(visitor.getByRole("button", { name: "List view" })).toHaveClass(
    /chosen/,
  );
  await visitor.getByRole("button", { name: "Sort items" }).click();
  await visitor.getByRole("option", { name: "Title" }).click();
  await expect(
    visitor.getByRole("button", { name: "Sort items" }).locator(".sortDir svg"),
  ).toHaveClass(/lucide-arrow-up/);
  await visitor.getByRole("button", { name: "Sort items" }).click();
  await visitor.getByRole("option", { name: "Title" }).click();
  await expect(
    visitor.getByRole("button", { name: "Sort items" }).locator(".sortDir svg"),
  ).toHaveClass(/lucide-arrow-down/);
  await expect(
    visitor.getByRole("toolbar", { name: "Tag filters" }),
  ).toBeVisible();
  await expect(
    visitor.getByRole("toolbar", { name: "Saved filters" }),
  ).toHaveCount(0);
  await visitor
    .getByPlaceholder("e.g. word or .tag")
    .fill("album | missing");
  await expect(visitor.locator("article")).toHaveCount(1);
  await expect(visitor.locator(".heading.desktop .headingLine > span")).toHaveText("1/1");
  await visitor
    .getByPlaceholder("e.g. word or .tag")
    .fill("missing | .film");
  await expect(visitor.locator("article")).toHaveCount(0);
  await expect(visitor.getByRole("heading", { name: "No matching items" })).toBeVisible();
  await expect(visitor.locator(".searchTips li")).toHaveText([
    "Space means and: .tv .film needs both tags.",
    "Use or or | for alternatives: .film or .tv.",
    "Long-press a tag chip to add it as an OR option.",
    ".tag matches a tag. Plain words search any other field.",
  ]);
  await expect(visitor.locator(".searchTips")).toHaveCSS("text-align", "center");
  await expect(visitor.locator(".heading.desktop .headingLine > span")).toHaveText("0/1");
  await visitor.getByRole("button", { name: "Clear filter", exact: true }).click();
  await visitor.getByRole("button", { name: "Album", exact: true }).click();
  await expect(visitor.getByRole("dialog")).toContainText("Album");
  await expect(visitor.getByText("Add link")).toHaveCount(0);
  expect(
    (
      await visitor.request.put("/api/items", {
        data: saved.library.items[0],
      })
    ).status(),
  ).toBe(401);
  const other = await browser.newContext();
  const origin = new URL(url).origin;
  const created = await other.request.post(origin + "/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      name: "other-" + randomUUID().slice(0, 8),
      email: randomUUID() + "@example.com",
      password: randomUUID(),
    },
  });
  expect(created.ok()).toBe(true);
  const privateData = await (
    await other.request.get(origin + "/api/library")
  ).json();
  expect(privateData.library.items).toEqual([]);
  expect(privateData.user.id).not.toBe(original.user.id);
  const foreign = await other.request.put(origin + "/api/items", {
    data: saved.library.items[0],
  });
  expect(foreign.status()).toBe(403);
  await other.close();
  await dialog.getByText("Public link").click();
  await dialog
    .getByRole("button", { name: "Save filter", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await visitor.reload();
  await expect(visitor.getByText(/no longer available/)).toBeVisible();
  await page.getByRole("button", { name: "Manage Albums" }).click();
  await dialog.getByText("Public link").click();
  await dialog.getByText("Save and share").click();
  const newURL = await dialog.getByLabel("Public URL").inputValue();
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Edit music", exact: true }).click();
  const remove = dialog.getByRole("button", { name: "Delete tag" });
  await remove.click();
  await expect(dialog).toContainText("1 public link will stop working");
  await remove.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByPlaceholder("e.g. word or .tag")).toHaveValue(
    "",
  );
  await visitor.goto(newURL);
  await expect(visitor.getByText(/no longer available/)).toBeVisible();
  await visitor.close();
  await page.context().setOffline(true);
  await page.reload();
  await expect(page.getByText("Album", { exact: true })).toBeVisible();
  await page
    .getByPlaceholder("e.g. word or .tag")
    .fill("1999-02-18 .rock");
  await expect(page.locator("article")).toHaveCount(1);
  await page.context().setOffline(false);
  await page.reload();
  await page.getByRole("button", { name: "Account and appearance" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.context().setOffline(true);
  await page.reload();
  await expect(page.locator("article")).toHaveCount(6);
  await expect(page.getByText("Album", { exact: true })).toHaveCount(0);
  await page.context().setOffline(false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.screenshot({ path: "test-results/sign-in-mobile.png" });
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Album", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Album", { exact: true })).toBeVisible();
});

test("browse and search icons, save a color and restore name-only tags", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByText("Explore demo").click();
  const edit = page.getByRole("button", { name: "Edit music", exact: true });
  await edit.click();
  const dialog = page.getByRole("dialog");
  const glyphs = dialog.locator(".glyphs");
  await dialog.getByLabel("Next icons").click();
  await expect(
    glyphs.getByRole("button", { name: "A Arrow Down" }),
  ).toBeVisible();
  await expect(glyphs.locator("svg")).toHaveCount(28);
  await dialog.getByLabel("Previous icons").click();
  await expect(
    glyphs.getByRole("button", { name: "Music", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const search = dialog.getByLabel("Search icons");
  await search.fill("unknown-icon-xyz");
  await expect(dialog.getByText("No icons found")).toBeVisible();
  await search.fill("travel");
  const plane = glyphs.getByRole("button", { name: "Plane", exact: true });
  await expect(plane.locator("svg")).toBeVisible();
  await plane.click();
  await dialog.getByLabel("#ff7b71").click();
  await expect(dialog.locator(".pill .lucide-plane")).toHaveCSS(
    "color",
    "rgb(255, 123, 113)",
  );
  await page.screenshot({ path: "test-results/icon-picker.png" });
  await dialog.getByRole("button", { name: "Save tag" }).click();
  const tag = page
    .locator("article")
    .first()
    .getByRole("button", { name: "Filter by music" });
  await expect(tag.locator(".lucide-plane")).toBeVisible();
  await page.reload();
  await expect(tag.locator(".lucide-plane")).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await page.reload();
  await expect(tag.locator(".lucide-plane")).toBeVisible();
  await edit.click();
  await dialog.getByText("Use name only").click();
  await dialog.getByRole("button", { name: "Save tag" }).click();
  await expect(tag).toHaveText("music");
});

test("column view persists in this browser for the demo library", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Explore demo").click();
  await expect(page.locator(".cards")).not.toHaveClass(/rows/);
  await expect(page.getByRole("button", { name: "Grid view" })).toHaveClass(
    /chosen/,
  );
  await page.getByRole("button", { name: "List view" }).click();
  await expect(page.locator(".cards")).toHaveClass(/rows/);
  await expect(page.locator("html")).toHaveAttribute("data-view", "list");
  await page.reload();
  await expect(page.locator("article")).toHaveCount(6);
  await expect(page.locator(".cards")).toHaveClass(/rows/);
  await expect(page.getByRole("button", { name: "List view" })).toHaveClass(
    /chosen/,
  );
  await page.evaluate(() => localStorage.setItem("linklist-view", "nope"));
  await page.reload();
  await expect(page.locator(".cards")).not.toHaveClass(/rows/);
  await expect(page.getByRole("button", { name: "Grid view" })).toHaveClass(
    /chosen/,
  );
  await page.getByRole("button", { name: "Grid view" }).click();
  await page.reload();
  await expect(page.locator(".cards")).not.toHaveClass(/rows/);
  await expect(page.getByRole("button", { name: "Grid view" })).toHaveClass(
    /chosen/,
  );
});

test("item form tag chips toggle and de-dupe; cover sits under link label", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Explore demo").click();
  await expect(page.locator("article")).toHaveCount(6);
  await page.getByText("Add link", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Link", { exact: true })
    .fill("https://example.com/chip");
  await dialog.getByText("Enter details manually").click();
  const labelY = (await dialog.getByLabel("Link label").boundingBox())!.y;
  const coverY = (await dialog.getByLabel("Cover URL").boundingBox())!.y;
  const titleY = (await dialog
    .getByLabel("Title", { exact: true })
    .boundingBox())!.y;
  expect(labelY).toBeLessThan(coverY);
  expect(coverY).toBeLessThan(titleY);
  await dialog.getByLabel("Title", { exact: true }).fill("Chip album");
  const film = dialog.getByRole("button", { name: "film", exact: true });
  const music = dialog.getByRole("button", { name: "music", exact: true });
  const sciFi = dialog.getByRole("button", { name: "sci-fi", exact: true });
  await expect(film).toHaveAttribute("aria-pressed", "false");
  await expect(film.locator("svg")).toBeVisible();
  await expect(film).not.toContainText("film");
  await expect(sciFi).toContainText("sci-fi");
  await expect(sciFi.locator("svg")).toHaveCount(0);
  await film.click();
  await expect(film).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByLabel("Tags", { exact: true })).toHaveValue("film");
  await film.click();
  await expect(film).toHaveAttribute("aria-pressed", "false");
  await expect(dialog.getByLabel("Tags", { exact: true })).toHaveValue("");
  await music.click();
  await film.click();
  await expect(music).toHaveAttribute("aria-pressed", "true");
  await expect(film).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByLabel("Tags", { exact: true })).toHaveValue(
    "music, film",
  );
  await dialog
    .getByLabel("Tags", { exact: true })
    .fill("film, Film, MUSIC, film");
  await expect(film).toHaveAttribute("aria-pressed", "true");
  await expect(music).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog.getByLabel("Cover URL")).toBeVisible();
  await expect(film).toBeVisible();
  await dialog.getByRole("button", { name: "Save item" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Chip album", exact: true }).click();
  await page.getByRole("button", { name: "Edit item" }).click();
  await expect(dialog.getByLabel("Tags", { exact: true })).toHaveValue(
    "film, music",
  );
  await expect(film).toHaveAttribute("aria-pressed", "true");
  await expect(music).toHaveAttribute("aria-pressed", "true");
  await expect(
    dialog.getByRole("button", { name: "cd", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("signed-in tag icon and color edits close without a false busy error", async ({
  page,
}) => {
  const email = randomUUID() + "@example.com";
  const password = randomUUID();
  await page.goto("/");
  await page.getByRole("button", { name: /New to MayLinks/ }).click();
  await page
    .getByLabel("Username", { exact: true })
    .fill("editor-" + randomUUID().slice(0, 8));
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.getByText("Your library is empty")).toBeVisible();
  await page.getByRole("button", { name: "New tag" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tag name").fill("film");
  await dialog.getByRole("button", { name: "Save tag" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Edit film", exact: true }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Search icons").fill("film");
  await dialog
    .locator(".glyphs")
    .getByRole("button", { name: "Film", exact: true })
    .click();
  await dialog.getByLabel("#ff7b71").click();
  await expect(dialog.locator(".pill .lucide-film")).toHaveCSS(
    "color",
    "rgb(255, 123, 113)",
  );
  await dialog.getByRole("button", { name: "Save tag" }).click();
  await expect(page.getByText("Please try again in a moment.")).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  const film = page.locator(".tagrow").filter({ hasText: "film" });
  await expect(film.locator(".lucide-film")).toBeVisible();
  await expect(film.locator(".mark")).toHaveCSS("color", "rgb(255, 123, 113)");
  const saved = await (await page.request.get("/api/library")).json();
  expect(saved.library.tags).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        name: "film",
        icon: "Film",
        color: "#ff7b71",
      }),
    ]),
  );
});


function meta(html: string, key: string) {
  const property = html.match(
    new RegExp(
      `<meta[^>]+(?:property|name)="${key}"[^>]+content="([^"]+)"`,
      "i",
    ),
  );
  const reversed = html.match(
    new RegExp(
      `<meta[^>]+content="([^"]+)"[^>]+(?:property|name)="${key}"`,
      "i",
    ),
  );
  return property?.[1] || reversed?.[1] || "";
}

test("link previews expose absolute Open Graph and Twitter metadata", async ({
  request,
}) => {
  const home = await request.get("/");
  expect(home.ok()).toBe(true);
  const html = await home.text();
  expect(meta(html, "og:title")).toBe("MayLinks");
  expect(meta(html, "og:description")).toBe(
    "A personal library for your links.",
  );
  const image = meta(html, "og:image");
  expect(image).toMatch(/^https?:\/\//);
  expect(meta(html, "twitter:card")).toBe("summary_large_image");
  const preview = await request.get(new URL(image).pathname);
  expect(preview.status()).toBe(200);
  expect(preview.headers()["content-type"]).toContain("image/png");
  const png = await preview.body();
  expect(png.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  );
  expect(png.readUInt32BE(16)).toBe(1200);
  expect(png.readUInt32BE(20)).toBe(630);
  expect(png.length).toBeLessThan(300 * 1024);

  const missing = await request.get("/u/nobody/missing");
  expect(missing.ok()).toBe(true);
  const missingHtml = await missing.text();
  expect(meta(missingHtml, "og:title")).toBe("MayLinks");
  expect(meta(missingHtml, "og:image")).toMatch(
    /^https?:\/\/[^"]+\/opengraph-image/,
  );
  expect(meta(missingHtml, "twitter:card")).toBe("summary_large_image");
  expect((await request.get("/share/00000000-0000-4000-8000-000000000000")).status()).toBe(
    404,
  );
  expect(
    (await request.get("/api/share/00000000-0000-4000-8000-000000000000")).status(),
  ).toBe(404);
});
