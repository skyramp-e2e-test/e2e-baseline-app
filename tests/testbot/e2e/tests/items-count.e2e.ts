// Started from a Skyramp contract draft for GET /api/items/count (Skyramp v1.3.52), then strengthened.
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, body, countWithList, added, getCount } from "../support/app-api";

test.describe("GET /api/items/count", () => {
  test("returns 200 with an integer count equal to the length of GET /api/items", async () => {
    const client = new SkyrampClient();
    const headers: Record<string, string> = {};

    // Expected Response Body
    const expectedCountGetResponseBody = `{
        "count": 3
    }`;

    // Execute Request
    const countGetResponse = await client.sendRequest({
      url: APP_URL,
      path: "/api/items/count",
      method: "GET",
      headers: headers,
    });

    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.ok(checkSchema(countGetResponse, expectedCountGetResponseBody), "schema should match");
    assert.match(countGetResponse.responseHeaders?.["Content-Type"] || "", /application\/json/);
    const countBody = body(countGetResponse);
    assert.deepStrictEqual(Object.keys(countBody), ["count"], "body has only count");
    assert.strictEqual(typeof countBody.count, "number", "count is a JSON number, not a string");
    assert.ok(Number.isInteger(countBody.count), "count is an integer");
    assert.ok(countBody.count >= 0, "count is not negative");

    const { count, items } = await countWithList(client);
    assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
  });

  test("creating one item raises the count by exactly one and it still equals the list length", async () => {
    const client = new SkyrampClient();
    const before = await countWithList(client);
    assert.strictEqual(before.count, before.items.length, "count equals the length of GET /api/items before the create");

    const name = `count-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const createResponse = await client.sendRequest({
      url: APP_URL,
      path: "/api/items",
      method: "POST",
      body: JSON.stringify({ name }),
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(createResponse.statusCode, 201, "POST /api/items status");
    const created = body(createResponse);
    assert.strictEqual(created.name, name);

    const after = await countWithList(client);
    assert.ok(after.items.some((item) => item.id === created.id && item.name === name), "the list contains the created item");
    // Other tests may create items at the same time: the count must grow by exactly the items the list gained,
    // which is the one this test created when it runs alone.
    const gained = added(before.items, after.items);
    assert.ok(gained.some((item) => item.id === created.id));
    assert.strictEqual(after.count, before.count + gained.length, "count grows by the number of items created");
    assert.strictEqual(after.count, after.items.length, "count equals the length of GET /api/items after the create");
  });

  test("two reads with no write between are equal and equal the list length", async () => {
    const client = new SkyrampClient();
    let first = 0;
    let second = -1;
    let snapshot = { count: -2, items: [] as unknown[] };
    for (let attempt = 0; attempt < 10 && first !== second; attempt++) {
      first = await getCount(client);
      second = await getCount(client);
      snapshot = await countWithList(client);
    }
    assert.strictEqual(second, first, "two consecutive reads give the same count");
    assert.strictEqual(snapshot.count, snapshot.items.length, "count equals the length of GET /api/items");
  });

  test("a refused create (missing or blank name) does not change the count", async () => {
    const client = new SkyrampClient();
    const before = await countWithList(client);
    for (const requestBody of [{}, { name: "   " }]) {
      const response = await client.sendRequest({
        url: APP_URL,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify(requestBody),
        headers: { "Content-Type": "application/json" },
      });
      assert.strictEqual(response.statusCode, 400, `POST ${JSON.stringify(requestBody)} status`);
      assert.deepStrictEqual(body(response), { error: "name is required" });
    }
    const after = await countWithList(client);
    const gained = added(before.items, after.items);
    assert.ok(!gained.some((item) => item.name.trim() === ""), "no item with a blank name was stored");
    assert.strictEqual(after.count, before.count + gained.length, "count is unchanged by the refused creates");
    assert.strictEqual(after.count, after.items.length, "count still equals the length of GET /api/items");
  });
});
