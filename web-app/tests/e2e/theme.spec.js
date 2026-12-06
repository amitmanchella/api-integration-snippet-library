const { test, expect } = require("./fixtures");

const theme = page => page.evaluate(() => document.documentElement.dataset.theme);
const bg = page => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test("defaults to the OS colour scheme before any choice is stored", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  expect(await theme(page)).toBe("light");

  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  expect(await theme(page)).toBe("dark");
});

test("toggle flips the theme, changes colours and persists across reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const darkBg = await bg(page);

  await page.locator("#themeToggle").click();
  expect(await theme(page)).toBe("light");
  expect(await bg(page)).not.toBe(darkBg);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");

  await page.reload();
  expect(await theme(page)).toBe("light");

  await page.locator("#themeToggle").click();
  expect(await theme(page)).toBe("dark");
  await page.reload();
  expect(await theme(page)).toBe("dark");
  expect(await bg(page)).toBe(darkBg);
});

test("theme is applied before first paint (no flash)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/", { waitUntil: "commit" });
  await page.waitForSelector("body");
  expect(await theme(page)).toBe("light");
});

test("snippet loading/error messages use classes, not inline styles", async ({ page }) => {
  await page.route("**/vendors/github/snippet.md", route => route.fulfill({ status: 500, body: "x" }));
  await page.goto("/");
  await page.locator(".vendor-card", { hasText: "GitHub" }).first().click();
  const err = page.locator("#snippetView .error-msg");
  await expect(err).toBeVisible();
  await expect(page.locator("#snippetView [style]")).toHaveCount(0);
});
