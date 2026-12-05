// Started from a Skyramp contract draft for GET /login (Skyramp v1.3.52), then strengthened.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, body } from "../support/app-api";

async function expectPage(path: string, marker: string) {
  const client = new SkyrampClient();
  const response = await client.sendRequest({ url: APP_URL, path, method: "GET", headers: {} });
  assert.strictEqual(response.statusCode, 200, "status code");
  assert.match(response.responseHeaders?.["Content-Type"] || "", /text\/html/);
  assert.ok((response.responseBody || "").includes(marker), `page contains ${marker}`);
}

test.describe("pages", () => {
  test("GET / serves its HTML page", async () => {
    await expectPage("/", "<title>");
  });

  test("GET /login serves its HTML page", async () => {
    await expectPage("/login", 'data-testid="login-form"');
  });

  test("GET /items serves its HTML page", async () => {
    await expectPage("/items", 'data-testid="items-list"');
  });

  test("an unknown path returns 404 {error: Not found}", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({ url: APP_URL, path: "/nope", method: "GET" });
    assert.strictEqual(response.statusCode, 404);
    assert.deepStrictEqual(body(response), { error: "Not found" });
  });
});
