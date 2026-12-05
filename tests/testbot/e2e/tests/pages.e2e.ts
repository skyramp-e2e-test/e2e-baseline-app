// Started from the Skyramp contract draft for GET /static/styles.css.
import { test, expect } from "@skyramp/skyramp";
import { send } from "../support/app-api";

test.describe("pages", () => {
  test("home, login and items pages are served as HTML", async () => {
    const pages: Array<[string, string]> = [
      ["/", 'data-testid="home-heading"'],
      ["/login", 'data-testid="login-form"'],
      ["/items", 'data-testid="add-item-form"'],
    ];
    for (const [p, testId] of pages) {
      const res = await send("GET", p);
      expect(res.status, p).toBe(200);
      expect(res.headers["content-type"], p).toContain("text/html");
      expect(res.text, p).toContain(testId);
    }
  });

});
