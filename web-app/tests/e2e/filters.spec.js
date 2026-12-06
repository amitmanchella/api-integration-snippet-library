const { test, expect, vendors } = require("./fixtures");

const cards = page => page.locator("#vendorResults .vendor-card");
const names = page => page.locator("#vendorResults .vendor-card .vendor-title").evaluateAll(
  els => els.map(e => e.firstChild.textContent.trim()));
const topicChip = (page, t) => page.locator(`#topicFilters .chip[data-topic="${t}"]`);
const favChip = page => page.locator("#topicFilters .fav-filter");
const star = (page, name) => cards(page).filter({ hasText: name }).locator(".fav-btn");

const allTopics = [...new Set(vendors.flatMap(v => v.topics))];
const withAll = ts => vendors.filter(v => ts.every(t => v.topics.includes(t))).map(v => v.vendorName);

test("renders one chip per unique topic plus a Favourites chip", async ({ page }) => {
  await page.goto("/");
  await expect(cards(page)).toHaveCount(vendors.length);
  for (const t of allTopics) await expect(topicChip(page, t)).toHaveCount(1);
  await expect(page.locator("#topicFilters .chip[data-topic]")).toHaveCount(allTopics.length);
  await expect(favChip(page)).toHaveCount(1);
});

test("selected topics are ANDed together and combined with search", async ({ page }) => {
  await page.goto("/");

  await topicChip(page, "authentication").click();
  await expect(topicChip(page, "authentication")).toHaveClass(/\bactive\b/);
  expect(await names(page)).toEqual(withAll(["authentication"]));

  await topicChip(page, "payments").click();
  expect(await names(page)).toEqual(withAll(["authentication", "payments"]));

  await topicChip(page, "payments").click();
  await expect(topicChip(page, "payments")).not.toHaveClass(/\bactive\b/);
  await page.locator("#searchBox").fill("twil");
  expect(await names(page)).toEqual(["Twilio"]);

  await topicChip(page, "repos").click();
  await expect(cards(page)).toHaveCount(0);
  await expect(page.locator("#vendorResults")).toContainText("No matches");
});

test("favourite star toggles without opening the snippet and persists across reload", async ({ page }) => {
  await page.goto("/");
  const s = star(page, "Twilio");
  await expect(s).toHaveAttribute("aria-pressed", "false");
  await s.click();
  await expect(star(page, "Twilio")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#snippetView")).toBeEmpty();
  await expect(page.locator(".vendor-card.active")).toHaveCount(0);

  await favChip(page).click();
  await expect(favChip(page)).toHaveClass(/\bactive\b/);
  expect(await names(page)).toEqual(["Twilio"]);

  await page.reload();
  await expect(star(page, "Twilio")).toHaveAttribute("aria-pressed", "true");
  await favChip(page).click();
  expect(await names(page)).toEqual(["Twilio"]);

  await star(page, "Twilio").click();
  await expect(cards(page)).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("favourites") || "[]"))).toEqual([]);
});

test("opening a snippet keeps the current filters applied", async ({ page }) => {
  await page.goto("/");
  await topicChip(page, "payments").click();
  await cards(page).filter({ hasText: "Stripe" }).click();
  await expect(page.locator(".vendor-card.active")).toContainText("Stripe");
  expect(await names(page)).toEqual(withAll(["payments"]));
});

test("keyboard focus stays on a chip or star after toggling it", async ({ page }) => {
  await page.goto("/");
  await topicChip(page, "authentication").focus();
  await page.keyboard.press("Enter");
  await expect(topicChip(page, "authentication")).toHaveClass(/\bactive\b/);
  await expect(topicChip(page, "authentication")).toBeFocused();

  await star(page, "Stripe").focus();
  await page.keyboard.press("Enter");
  await expect(star(page, "Stripe")).toHaveAttribute("aria-pressed", "true");
  await expect(star(page, "Stripe")).toBeFocused();
  await expect(page.locator("#snippetView")).toBeEmpty();
});

test("selection is cleared when filters leave no matches", async ({ page }) => {
  await page.goto("/");
  await cards(page).filter({ hasText: "Stripe" }).click();
  await expect(page.locator("#snippetView .code-block").first()).toBeVisible();
  await topicChip(page, "repos").click();
  await topicChip(page, "sms").click();
  await expect(cards(page)).toHaveCount(0);
  await topicChip(page, "repos").click();
  await topicChip(page, "sms").click();
  await expect(cards(page)).toHaveCount(vendors.length);
  await expect(page.locator(".vendor-card.active")).toHaveCount(0);
});
