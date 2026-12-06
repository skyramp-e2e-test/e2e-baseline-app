// Health checks and the JSON 404 for unknown paths.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, json } from "../support/app-api";

test("health and healthz answer ok", async () => {
  const client = new SkyrampClient();
  for (const path of ["/health", "/healthz"]) {
    const response = await client.sendRequest({ url: APP_URL, path, method: "GET" });
    assert.strictEqual(response.statusCode, 200, `${path} status code`);
    assert.deepStrictEqual(json(response), { status: "ok" }, `${path} body`);
  }
});

test("an unknown path answers a JSON 404", async () => {
  const client = new SkyrampClient();
  const response = await client.sendRequest({ url: APP_URL, path: "/api/does-not-exist", method: "GET" });
  assert.strictEqual(response.statusCode, 404, "status code");
  assert.deepStrictEqual(json(response), { error: "Not found" }, "body");
});
