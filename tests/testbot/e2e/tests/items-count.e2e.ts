// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count must answer {"count": <number of stored items>}.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// Tests in this file run one after another in one worker (the config sets no fullyParallel), so their creates
// do not interleave with the whole-list comparisons.

function headerValue(headers: Record<string, unknown>, name: string): string {
  const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name);
  const value = key ? headers[key] : undefined;
  return Array.isArray(value) ? String(value[0]) : String(value ?? "");
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "GET /api/items status code");
  const items = JSON.parse(itemsGetResponse.responseBody);
  assert.ok(Array.isArray(items), "GET /api/items answers an array");
  return items;
}

async function readCount(client: SkyrampClient): Promise<number> {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
  });
  assert.strictEqual(countGetResponse.statusCode, 200, "GET /api/items/count status code");
  const body = JSON.parse(countGetResponse.responseBody);
  assert.ok(Number.isInteger(body.count), `count is an integer, got ${JSON.stringify(body.count)}`);
  return body.count;
}

async function createItem(client: SkyrampClient, prefix: string): Promise<{ id: number; name: string }> {
  // Request Body
  const itemsPostRequestBody = `{
        "name": "${prefix}"
    }`;
  const name = uniqueSuffix(prefix);
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "POST /api/items status code");
  const created = JSON.parse(itemsPostResponse.responseBody);
  assert.strictEqual(created.name, name, "created item keeps the name sent");
  return created;
}

test("count equals the number of items in the items list", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const items = await listItems(client);
  const count = await readCount(client);
  assert.strictEqual(count, items.length, "count equals GET /api/items length");

  const created = await createItem(client, "count-check");
  const itemsAfter = await listItems(client);
  assert.ok(itemsAfter.some((i) => i.id === created.id && i.name === created.name), "created item is listed");
  const countAfter = await readCount(client);
  assert.strictEqual(countAfter, itemsAfter.length, "count equals GET /api/items length after a create");
});

test("count rises by exactly one for each created item", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const c0 = await readCount(client);
  await createItem(client, "count-inc");
  const c1 = await readCount(client);
  assert.strictEqual(c1, c0 + 1, "count after one create");

  await createItem(client, "count-inc");
  await createItem(client, "count-inc");
  const c3 = await readCount(client);
  assert.strictEqual(c3, c0 + 3, "count after three creates");
});

test("a refused create leaves the count unchanged", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const c0 = await readCount(client);

  for (const itemsPost1RequestBody of [`{}`, `{"name": "   "}`]) {
    const itemsPost1Response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: itemsPost1RequestBody,
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, `status code for ${itemsPost1RequestBody}`);
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: "name is required" });
  }

  const c1 = await readCount(client);
  assert.strictEqual(c1, c0, "count unchanged after refused creates");
  const items = await listItems(client);
  assert.strictEqual(c1, items.length, "count equals GET /api/items length");
});

test("count answers JSON with only an integer count and is stable across reads", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const bodies: unknown[] = [];
  for (let i = 0; i < 2; i++) {
    const countGetResponse = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items/count",
      method: "GET",
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.match(headerValue(countGetResponse.responseHeaders, "content-type"), /^application\/json/);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], "body has the single key count");
    assert.strictEqual(typeof body.count, "number", "count is a number, not a string");
    assert.ok(Number.isInteger(body.count) && body.count >= 0, `count is a non-negative integer, got ${body.count}`);
    bodies.push(body);
  }
  assert.deepStrictEqual(bodies[1], bodies[0], "two reads with no writes give the same count");
});

test("count equals the number of stored items right after a create", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const created = await createItem(client, "count-f1");
  const items = await listItems(client);
  assert.ok(items.some((i) => i.id === created.id), "created item is listed");
  const count = await readCount(client);
  assert.strictEqual(count, items.length, "count equals GET /api/items length, not one more");
});
