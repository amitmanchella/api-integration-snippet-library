const { test, expect } = require("./fixtures");

for (const width of [375, 900, 1280]) {
  test(`no horizontal overflow and snippet stays visible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await page.locator(".vendor-card", { hasText: "Stripe" }).first().click();
    await expect(page.locator("#snippetView .code-block").first()).toBeVisible();

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(width);
    const box = await page.locator("#snippetView").boundingBox();
    expect(box.height).toBeGreaterThan(200);
  });
}
