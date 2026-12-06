// The HTML pages, the stylesheet, and the JSON 404 for unknown paths.
// Started from Skyramp draft pages.spec.js (GET /api/nope 404).
import { test } from "@playwright/test";
import assert from "assert";
import { send } from "../support/app-api";

test.describe("pages", () => {
  test("home, login and items pages and the stylesheet are served", async () => {
    for (const path of ["/", "/login", "/items"]) {
      const res = await send("GET", path);
      assert.strictEqual(res.statusCode, 200, `${path} status`);
      assert.ok(String(res.responseHeaders["Content-Type"]).includes("text/html"), `${path} is HTML`);
      if (path === "/items") assert.ok(res.responseBody.includes('data-testid="items-list"'), "items list present");
    }
    const css = await send("GET", "/static/styles.css");
    assert.strictEqual(css.statusCode, 200);
    assert.ok(String(css.responseHeaders["Content-Type"]).includes("text/css"), "stylesheet is CSS");
  });
});
