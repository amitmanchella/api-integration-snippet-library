const { test, expect } = require("./fixtures");

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("every code block gets a Copy button that copies its text", async ({ page }) => {
  await page.goto("/");
  await page.locator(".vendor-card", { hasText: "Stripe" }).first().click();

  const blocks = page.locator("#snippetView .code-block");
  await expect(blocks.first()).toBeVisible();
  const preCount = await page.locator("#snippetView pre").count();
  expect(preCount).toBeGreaterThan(0);
  await expect(blocks).toHaveCount(preCount);
  await expect(page.locator("#snippetView .code-block > .copy-btn")).toHaveCount(preCount);

  const block = blocks.first();
  const btn = block.locator(".copy-btn");
  await expect(btn).toHaveText("Copy");
  await btn.click();
  await expect(btn).toHaveText("Copied!");

  const expected = await block.locator("pre").innerText();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip.trim()).toBe(expected.trim());

  await expect(btn).toHaveText("Copy", { timeout: 5000 });
});
