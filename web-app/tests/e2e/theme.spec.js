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
  await page.addInitScript(() => {
    localStorage.setItem("theme", "light");
    // Record the theme at the moment <body> is inserted, before anything can paint.
    new MutationObserver((records, obs) => {
      for (const r of records) for (const n of r.addedNodes) {
        if (n.nodeName === "BODY") {
          window.__themeAtBody = document.documentElement.dataset.theme ?? null;
          obs.disconnect();
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  expect(await page.evaluate(() => window.__themeAtBody)).toBe("light");
});

test("snippet loading/error messages use classes, not inline styles", async ({ page }) => {
  let release;
  const gate = new Promise(r => { release = r; });
  await page.route("**/vendors/github/snippet.md", async route => {
    await gate;
    route.fulfill({ status: 500, body: "x" });
  });
  await page.goto("/");
  await page.locator(".vendor-card", { hasText: "GitHub" }).first().click();
  await expect(page.locator("#snippetView .loading-msg")).toBeVisible();
  await expect(page.locator("#snippetView [style]")).toHaveCount(0);
  release();
  const err = page.locator("#snippetView .error-msg");
  await expect(err).toBeVisible();
  await expect(page.locator("#snippetView [style]")).toHaveCount(0);
});
