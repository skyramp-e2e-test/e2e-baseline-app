// Started from a Skyramp v1.3.56 contract draft for GET /api/summary on the labels service (e2e-repo-3).
import { test, SkyrampClient, checkSchema, getBaseUrl } from "@skyramp/skyramp";
import * as assert from "assert";

// URLs for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");
const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// contract test for /api/summary GET
test("GET /api/summary items count agrees with the app items list and count", async () => {
  // Invocation of Skyramp Client
  const client = new SkyrampClient();

  // Expected Response Body
  const expectedSummaryGetResponseBody = `{
    "items": 5,
    "labels": 0
  }`;

  const itemsResponse = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
  assert.strictEqual(itemsResponse.statusCode, 200, "status code");
  const items = JSON.parse(itemsResponse.responseBody);

  // Execute Request
  const summaryGetResponse = await client.sendRequest({
    url: URL,
    path: "/api/summary",
    method: "GET",
  });
  assert.strictEqual(summaryGetResponse.statusCode, 200, "status code");
  assert.ok(checkSchema(summaryGetResponse, expectedSummaryGetResponseBody), "schema should match");
  const summary = JSON.parse(summaryGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(summary).sort(), ["items", "labels"]);
  assert.ok(Number.isInteger(summary.labels), "labels is an integer");
  assert.strictEqual(summary.items, items.length, "summary items equals GET /api/items length");

  const countResponse = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
  assert.strictEqual(countResponse.statusCode, 200, "status code");
  assert.strictEqual(summary.items, JSON.parse(countResponse.responseBody).count, "summary items equals GET /api/items/count");
});
