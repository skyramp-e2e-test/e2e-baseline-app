// Contract tests for GET /api/items/count, from the Skyramp draft for that request.
// The count must be the number of rows in items: the length of GET /api/items, not one more.
import { test, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, client, body, createItem, getCount, listItems, uniqueName } from "../support/app-api";

test.describe("GET /api/items/count", () => {
  test("answers 200 with a single non-negative integer count", async () => {
    const response = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });

    assert.strictEqual(response.statusCode, 200, "status code");
    assert.match(response.responseHeaders?.["Content-Type"] ?? "", /application\/json/);
    assert.ok(checkSchema(response, `{"count": 19}`), "schema should match");
    const parsed = body(response);
    assert.deepStrictEqual(Object.keys(parsed), ["count"], "count is the only field");
    assert.strictEqual(typeof parsed.count, "number", "count is a number, not a string");
    assert.ok(Number.isInteger(parsed.count), "count is an integer");
    assert.ok(parsed.count >= 0, "count is not negative");
  });

  test("count equals the length of GET /api/items", async () => {
    const { status: countStatus, count } = await getCount();
    const { status: listStatus, items } = await listItems();

    assert.strictEqual(countStatus, 200);
    assert.strictEqual(listStatus, 200);
    assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
  });

  test("count equals the length of GET /api/items once the table holds an item", async () => {
    const name = uniqueName("cf2");
    const created = await createItem(name);
    assert.strictEqual(created.status, 201);

    const { status: countStatus, count } = await getCount();
    const { status: listStatus, items } = await listItems();

    assert.strictEqual(countStatus, 200);
    assert.strictEqual(listStatus, 200);
    assert.ok(items.some((i) => i.id === created.body.id && i.name === name), "seeded item is listed");
    assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
  });

  test("creating one item raises the count by exactly one, to the list length", async () => {
    const { count: c0 } = await getCount();
    const name = uniqueName("cf3");
    const created = await createItem(name);
    assert.strictEqual(created.status, 201);
    assert.strictEqual(created.body.name, name);

    const { count: c1 } = await getCount();
    const { items } = await listItems();

    assert.strictEqual(c1, c0 + 1, "count goes up by exactly one");
    assert.strictEqual(c1, items.length, "count equals the length of GET /api/items");
  });

  test("creating an item whose name has surrounding spaces raises the count by exactly one", async () => {
    const { count: c0 } = await getCount();
    const name = uniqueName("cf4");
    const created = await createItem(`  ${name}  `);
    assert.strictEqual(created.status, 201);
    assert.strictEqual(created.body.name, name, "name is stored trimmed");

    const { count: c1 } = await getCount();
    const { items } = await listItems();

    assert.strictEqual(c1, c0 + 1, "count goes up by exactly one");
    assert.strictEqual(c1, items.length, "count equals the length of GET /api/items");
  });

  test("count is the number of listed items, not one more", async () => {
    const { status: countStatus, count } = await getCount();
    const { status: listStatus, items } = await listItems();

    assert.strictEqual(countStatus, 200);
    assert.strictEqual(listStatus, 200);
    assert.notStrictEqual(count, items.length + 1, "count is not the list length plus one");
    assert.strictEqual(count, items.length, "count equals the number of listed items, not one more");
  });

  test("a rejected create leaves the count unchanged", async () => {
    const { count: c0 } = await getCount();

    const blank = await createItem("   ");
    assert.strictEqual(blank.status, 400);
    const missing = await client.sendRequest({
      url: APP_URL,
      path: "/api/items",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.strictEqual(missing.statusCode, 400);

    const { count: c1 } = await getCount();
    const { items } = await listItems();
    assert.strictEqual(c1, c0, "count is unchanged after rejected creates");
    assert.strictEqual(c1, items.length, "count equals the length of GET /api/items");
  });

  test("creating three items raises the count by exactly three, to the list length", async () => {
    const { count: c0 } = await getCount();
    const names = [uniqueName("many"), uniqueName("many"), uniqueName("many")];
    for (const name of names) {
      const created = await createItem(name);
      assert.strictEqual(created.status, 201);
    }

    const { count: c1 } = await getCount();
    const { items } = await listItems();

    for (const name of names) assert.ok(items.some((i) => i.name === name), `${name} is listed`);
    assert.strictEqual(c1, c0 + 3, "count goes up by exactly three");
    assert.strictEqual(c1, items.length, "count equals the length of GET /api/items");
  });
});
