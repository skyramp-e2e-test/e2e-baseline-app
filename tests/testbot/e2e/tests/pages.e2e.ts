// Pages of e2e-baseline-app. Started from a Skyramp contract draft of GET /static/styles.css.
import { test } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { header, send } from "../support/app-api";

async function expectPage(path: string, marker: string) {
  const res = await send("GET", path);
  expect(res.statusCode).toBe(200);
  expect(header(res, "content-type")).toContain("text/html");
  expect(res.responseBody).toContain(marker);
}

test.describe("HTML pages", () => {
  test("GET / returns its page", async () => {
    await expectPage("/", 'data-testid="home-heading"');
  });

  test("GET /login returns its page", async () => {
    await expectPage("/login", 'data-testid="login-form"');
  });

  test("GET /items returns its page", async () => {
    await expectPage("/items", 'data-testid="add-item-form"');
  });
});
