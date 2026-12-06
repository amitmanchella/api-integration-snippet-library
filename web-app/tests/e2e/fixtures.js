// Serves the repo's own metadata-index.json and vendor snippets instead of
// hitting raw.githubusercontent.com, so tests are offline and match the branch.
const base = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.resolve(__dirname, "../../..");
const RAW_PREFIX = "https://raw.githubusercontent.com/amitmanchella/api-integration-snippet-library/main/";

exports.test = base.test.extend({
  page: async ({ page }, use) => {
    await page.route(RAW_PREFIX + "**", route => {
      const rel = decodeURIComponent(new URL(route.request().url()).pathname.split("/main/")[1]);
      const file = path.join(REPO_ROOT, rel);
      if (!file.startsWith(REPO_ROOT) || !fs.existsSync(file)) {
        return route.fulfill({ status: 404, body: "not found" });
      }
      const type = file.endsWith(".json") ? "application/json" : "text/plain";
      route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(file) });
    });
    await use(page);
  },
});
exports.expect = base.expect;
exports.vendors = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "metadata-index.json"), "utf8")).vendors;
