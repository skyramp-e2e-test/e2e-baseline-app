// Contract tests for the health checks, the HTML pages and the 404 fallback, from the Skyramp draft for GET /health.
import { test } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, client, body } from "../support/app-api";

async function get(path: string) {
  return client.sendRequest({ url: APP_URL, path, method: "GET" });
}

test.describe("health checks", () => {
  test("GET /health answers 200 {status: ok}", async () => {
    const response = await get("/health");
    assert.strictEqual(response.statusCode, 200);
    assert.deepStrictEqual(body(response), { status: "ok" });
  });
});

test.describe("pages", () => {
  test("GET / serves the home page", async () => {
    const response = await get("/");
    assert.strictEqual(response.statusCode, 200);
    assert.match(response.responseHeaders?.["Content-Type"] ?? "", /text\/html/);
    assert.ok(response.responseBody?.includes('data-testid="home-heading"'));
  });
});

test("an unknown route answers 404 {error: Not found}", async () => {
  const response = await get("/api/nope");
  assert.strictEqual(response.statusCode, 404);
  assert.deepStrictEqual(body(response), { error: "Not found" });
});
