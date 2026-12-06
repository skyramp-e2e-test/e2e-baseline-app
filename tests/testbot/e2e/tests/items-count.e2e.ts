// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, POST /api/items, GET /api/items).
// GET /api/items/count must report the number of rows GET /api/items lists.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import * as assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

async function getCount(client) {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
  });
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  const body = JSON.parse(countGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ["count"], "body has exactly the key count");
  assert.ok(Number.isInteger(body.count), "count is an integer");
  return body.count;
}

async function listItems(client) {
  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
  const items = JSON.parse(itemsGetResponse.responseBody);
  assert.ok(Array.isArray(items), "GET /api/items returns an array");
  return items;
}

async function createItem(client, base) {
  const name = uniqueSuffix(base);
  // Request Body
  const itemsPostRequestBody = `{
    "name": "${base}"
  }`;
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name: name },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  const created = JSON.parse(itemsPostResponse.responseBody);
  assert.strictEqual(created.name, name, "created item has the name sent");
  return created;
}

test.describe("GET /api/items/count", () => {
  test.describe.configure({ mode: "serial" });

  test("count equals the number of items GET /api/items lists", async () => {
    const client = new SkyrampClient();
    const items = await listItems(client);
    const count = await getCount(client);
    assert.strictEqual(count, items.length, "count equals the number of items listed");
  });

  test("creating an item raises the count by exactly one", async () => {
    const client = new SkyrampClient();
    const before = await getCount(client);
    const created = await createItem(client, "count-item");
    const after = await getCount(client);
    const items = await listItems(client);
    assert.ok(items.some((i) => i.id === created.id && i.name === created.name), "created item is listed");
    assert.strictEqual(after, before + 1, "count rises by one after a create");
    assert.strictEqual(after, items.length, "count equals the number of items listed after a create");
  });

  test("a refused create leaves the count unchanged", async () => {
    const client = new SkyrampClient();
    const before = await getCount(client);

    const refusedResponse = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: "{}",
    });
    assert.strictEqual(refusedResponse.statusCode, 400, "status code for {}");
    assert.deepStrictEqual(JSON.parse(refusedResponse.responseBody), { error: "name is required" });

    const blankResponse = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: `{"name": "   "}`,
    });
    assert.strictEqual(blankResponse.statusCode, 400, "status code for a blank name");
    assert.deepStrictEqual(JSON.parse(blankResponse.responseBody), { error: "name is required" });

    const after = await getCount(client);
    const items = await listItems(client);
    assert.strictEqual(after, before, "count unchanged after refused creates");
    assert.strictEqual(after, items.length, "count equals the number of items listed");
  });

  test("count stays equal to the listed items after several creates", async () => {
    const client = new SkyrampClient();
    const before = await getCount(client);
    const created = [];
    for (let i = 0; i < 3; i++) {
      created.push(await createItem(client, `count-batch-${i}`));
    }
    const count = await getCount(client);
    const items = await listItems(client);
    for (const c of created) {
      assert.ok(items.some((i) => i.id === c.id && i.name === c.name), `created item ${c.name} is listed`);
    }
    assert.strictEqual(count, items.length, "count equals the number of items listed");
    assert.strictEqual(count, before + 3, "count rises by three after three creates");
  });
});
