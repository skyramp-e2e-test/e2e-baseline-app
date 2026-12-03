// Started from a Skyramp integration-test draft (Skyramp v1.3.56) for the requests below,
// then strengthened to check what GET /api/items/count must return.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// These tests compare the count with the whole list; the package config is not fullyParallel,
// so they run one after another in one worker, and each still runs when another fails.

type ItemsCountResponse = { count: number };
type Item = { id: number; name: string; created_at: string };

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "GET /api/items status code");
  const items = JSON.parse(itemsGetResponse.responseBody) as Item[];
  assert.ok(Array.isArray(items), "GET /api/items returns an array");
  return items;
}

async function readCount(client: SkyrampClient): Promise<number> {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
  });
  assert.strictEqual(countGetResponse.statusCode, 200, "GET /api/items/count status code");
  const body = JSON.parse(countGetResponse.responseBody) as ItemsCountResponse;
  assert.deepStrictEqual(Object.keys(body), ["count"], "body is {count}");
  assert.ok(Number.isInteger(body.count), `count is an integer, got ${JSON.stringify(body.count)}`);
  return body.count;
}

test("item count equals the number of items listed", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  for (let round = 1; round <= 2; round++) {
    const listed = (await listItems(client)).length;
    const count = await readCount(client);
    assert.strictEqual(count, listed, `round ${round}: count must equal the ${listed} items GET /api/items lists`);
  }
});

test("creating an item raises the count by exactly one and it still matches the list", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const countBefore = await readCount(client);
  const listedBefore = (await listItems(client)).length;

  const name = uniqueSuffix("items-count");
  // Request Body
  const itemsPostRequestBody = `{
        "name": "items-count"
    }`;
  // Execute Request
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "POST /api/items status code");
  const created = JSON.parse(itemsPostResponse.responseBody) as Item;
  assert.strictEqual(created.name, name, "created item has the name sent");

  const countAfter = await readCount(client);
  const itemsAfter = await listItems(client);
  assert.ok(itemsAfter.some((i) => i.id === created.id && i.name === name), "created item is listed");
  assert.strictEqual(itemsAfter.length, listedBefore + 1, "list grows by one");
  assert.strictEqual(countAfter, countBefore + 1, "count grows by exactly one");
  assert.strictEqual(countAfter, itemsAfter.length, `count must equal the ${itemsAfter.length} items listed after the create`);
});

test("a refused create leaves the count as it was", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const countBefore = await readCount(client);

  // Request Body
  const itemsPost1RequestBody = `{}`;
  // Execute Request
  const itemsPost1Response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPost1RequestBody,
  });
  assert.strictEqual(itemsPost1Response.statusCode, 400, "POST {} status code");
  assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: "name is required" });

  // Request Body
  const itemsPost2RequestBody = `{
        "name": "   "
    }`;
  // Execute Request
  const itemsPost2Response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPost2RequestBody,
  });
  assert.strictEqual(itemsPost2Response.statusCode, 400, "POST blank name status code");
  assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: "name is required" });

  const countAfter = await readCount(client);
  const listed = (await listItems(client)).length;
  assert.strictEqual(countAfter, countBefore, "count unchanged by refused creates");
  assert.strictEqual(countAfter, listed, `count must equal the ${listed} items listed`);
});
