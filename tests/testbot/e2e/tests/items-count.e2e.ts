// Functional tests for GET /api/items/count beside the existing item routes.
// Started from a Skyramp integration draft (Skyramp v1.3.56).
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

function header(response: any, name: string): string | undefined {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  if (key === undefined) return undefined;
  const value = headers[key];
  return Array.isArray(value) ? value.join(", ") : String(value);
}

async function getCount(client: SkyrampClient): Promise<number> {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
  });
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  const body = JSON.parse(countGetResponse.responseBody);
  assert.strictEqual(typeof body.count, "number", `count is a number: ${countGetResponse.responseBody}`);
  return body.count;
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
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

async function createItem(client: SkyrampClient, base: string): Promise<Item> {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "${base}"
  }`;
  const name = uniqueSuffix(base);
  // Execute Request
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  const created = JSON.parse(itemsPostResponse.responseBody);
  assert.strictEqual(created.name, name);
  return created;
}

test.describe("GET /api/items/count", () => {
  test.setTimeout(60000);

  test("answers 200 JSON with an integer count without sign-in", async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    // Execute Request (no cookie, no Authorization header)
    const countGetResponse = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items/count",
      method: "GET",
    });

    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.match(header(countGetResponse, "content-type") || "", /^application\/json/);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"]);
    assert.strictEqual(typeof body.count, "number", `count must be a JSON number, got ${countGetResponse.responseBody}`);
    assert.ok(Number.isInteger(body.count), "count is an integer");
    assert.ok(body.count >= 0, "count is non-negative");
  });

  test("count equals the length of the item list", async () => {
    const client = new SkyrampClient();
    // Make sure the table holds at least one item, so an always-zero count cannot pass.
    await createItem(client, "count-probe");
    const items = await listItems(client);
    const count = await getCount(client);
    assert.strictEqual(count, items.length);
  });

  test("count rises by exactly the number of items created", async () => {
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    const first = await createItem(client, "count-probe");
    assert.strictEqual(await getCount(client), c0 + 1);

    const second = await createItem(client, "count-probe");
    const third = await createItem(client, "count-probe");
    const c3 = await getCount(client);
    assert.strictEqual(c3, c0 + 3);

    const items = await listItems(client);
    assert.strictEqual(c3, items.length);
    const names = items.map((i) => i.name);
    for (const made of [first, second, third]) assert.ok(names.includes(made.name), `${made.name} is listed`);
  });

  test("count rises by exactly ten after ten concurrent creates", async () => {
    const client = new SkyrampClient();
    const c0 = await getCount(client);
    const created = await Promise.all(Array.from({ length: 10 }, () => createItem(client, "count-conc")));
    assert.strictEqual(new Set(created.map((c) => c.id)).size, 10);
    const c10 = await getCount(client);
    assert.strictEqual(c10, c0 + 10);
    assert.strictEqual(c10, (await listItems(client)).length);
  });

  test("refused creates leave the count unchanged", async () => {
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    for (const itemsPost1RequestBody of [`{}`, `{"name": "   "}`, `{"name": 123}`]) {
      // Execute Request
      const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody,
      });
      assert.strictEqual(itemsPost1Response.statusCode, 400, `status code for ${itemsPost1RequestBody}`);
      assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: "name is required" });
    }

    assert.strictEqual(await getCount(client), c0);
  });

  test("reading the count changes nothing", async () => {
    const client = new SkyrampClient();
    await createItem(client, "count-probe");
    const before = await listItems(client);
    const a = await getCount(client);
    const b = await getCount(client);
    const after = await listItems(client);
    assert.strictEqual(a, b);
    assert.strictEqual(a, before.length);
    assert.deepStrictEqual(after, before);
  });
});

test.describe("item routes beside the count route", () => {
  test.setTimeout(60000);

  test("GET /api/items lists a new item, ordered by id", async () => {
    const client = new SkyrampClient();
    const created = await createItem(client, "list-probe");
    assert.strictEqual(typeof created.id, "number");
    assert.ok(!Number.isNaN(Date.parse(created.created_at)), "created_at is a timestamp");

    const items = await listItems(client);
    const found = items.find((i) => i.id === created.id);
    assert.deepStrictEqual(found, { id: created.id, name: created.name, created_at: created.created_at });
    for (let i = 1; i < items.length; i++) {
      assert.ok(items[i].id > items[i - 1].id, `ids ascending at index ${i}`);
    }
  });
});
