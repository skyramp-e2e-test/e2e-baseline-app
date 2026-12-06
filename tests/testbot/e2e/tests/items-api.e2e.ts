// Started from a Skyramp v1.3.56 contract draft for POST /api/items.
import { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue, uniqueSuffix } from "@skyramp/skyramp";
import * as assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

async function listItems(client) {
  const itemsGetResponse = await client.sendRequest({ url: URL, path: "/api/items", method: "GET" });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
  return JSON.parse(itemsGetResponse.responseBody);
}

// contract test for /api/items POST
test("POST /api/items creates a trimmed item that GET /api/items lists", async () => {
  // Invocation of Skyramp Client
  const client = new SkyrampClient();
  const name = uniqueSuffix("r3a-item");

  // Request Body
  const itemsPostRequestBody = `{
    "name": "r3a-item"
  }`;

  // Expected Response Body
  const expectedItemsPostResponseBody = `{
    "created_at": "2026-12-06T00:00:00.000Z",
    "id": 7,
    "name": "r3a-item"
  }`;

  // Execute Request (the name is sent padded with spaces; the app trims it)
  const itemsPostResponse = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name: `  ${name}  ` },
  });

  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  assert.ok(checkSchema(itemsPostResponse, expectedItemsPostResponseBody), "schema should match");
  assert.strictEqual(getResponseValue(itemsPostResponse, "name"), name, "name is trimmed");
  const id = getResponseValue(itemsPostResponse, "id");
  assert.ok(Number.isInteger(id), "id is an integer");
  assert.ok(!Number.isNaN(Date.parse(getResponseValue(itemsPostResponse, "created_at"))), "created_at is a date");

  const items = await listItems(client);
  assert.ok(items.some((i) => i.id === id && i.name === name), "GET /api/items lists the created item");
});

test("POST /api/items with malformed JSON is a 400 client error and stores nothing", async () => {
  const client = new SkyrampClient();
  const before = await listItems(client);
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{bad",
  });
  assert.strictEqual(response.statusCode, 400, "status code for a malformed JSON body");
  const after = await listItems(client);
  const newIds = after.filter((i) => !before.some((b) => b.id === i.id));
  assert.ok(!newIds.some((i) => i.name.includes("bad")), "nothing stored from the malformed body");
});
