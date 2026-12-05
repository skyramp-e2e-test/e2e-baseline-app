// Started from a Skyramp integration draft (items-api.spec.js): list, count and create items.
// The app has no route to delete an item, so the items these tests create stay; each has a run-unique name.
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, readItemCount } from "../support/app-api";

type Item = { id: number; name: string; created_at: string };

async function createItem(client: SkyrampClient, name: string) {
  return client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: { "Content-Type": "application/json" },
  });
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const res = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
  assert.strictEqual(res.statusCode, 200, "GET /api/items status");
  const items = JSON.parse(res.responseBody);
  assert.ok(Array.isArray(items), "GET /api/items answers an array");
  return items;
}

test.describe("items API", () => {
  test("GET /api/items lists a created item with id, name and created_at, ordered by id", async () => {
    const client = new SkyrampClient();
    const name = uniqueSuffix("list");
    const created = await createItem(client, name);
    assert.strictEqual(created.statusCode, 201, "create status");
    const { id } = JSON.parse(created.responseBody);

    const items = await listItems(client);
    const found = items.find((i) => i.id === id);
    assert.ok(found, `item ${id} is listed`);
    assert.strictEqual(found!.name, name);
    assert.ok(!Number.isNaN(Date.parse(found!.created_at)), "created_at is a timestamp");
    for (let i = 1; i < items.length; i++) {
      assert.ok(items[i].id > items[i - 1].id, `ids ascend at position ${i}`);
    }
  });

  test("POST /api/items creates the item with its name trimmed", async () => {
    const client = new SkyrampClient();
    const name = uniqueSuffix("probe");
    const res = await createItem(client, `  ${name}  `);
    assert.strictEqual(res.statusCode, 201, "status code");
    const body = JSON.parse(res.responseBody);
    assert.strictEqual(typeof body.id, "number");
    assert.strictEqual(body.name, name);
    assert.ok(!Number.isNaN(Date.parse(body.created_at)), "created_at is a timestamp");

    const unicode = uniqueSuffix("ünïcødé 🚀");
    const uni = await createItem(client, unicode);
    assert.strictEqual(uni.statusCode, 201, "unicode status code");
    assert.strictEqual(JSON.parse(uni.responseBody).name, unicode);

    const formName = uniqueSuffix("form");
    const form = await client.sendRequest({
      url: APP_URL,
      path: "/api/items",
      method: "POST",
      formParams: { name: formName },
    });
    assert.strictEqual(form.statusCode, 201, "form-encoded status code");
    assert.strictEqual(JSON.parse(form.responseBody).name, formName);

    const listed = await listItems(client);
    for (const [id, n] of [[body.id, name], [JSON.parse(uni.responseBody).id, unicode], [JSON.parse(form.responseBody).id, formName]]) {
      assert.strictEqual(listed.find((i) => i.id === id)?.name, n, `item ${id} is listed as ${n}`);
    }
  });

  test("POST /api/items with a blank or non-string name is refused like a missing one", async () => {
    const client = new SkyrampClient();
    const before = await readItemCount(client);
    for (const payload of [{ name: "" }, { name: "   " }, { name: 123 }, { name: null }, { name: ["a"] }]) {
      const res = await client.sendRequest({
        url: APP_URL,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify(payload),
        headers: { "Content-Type": "application/json" },
      });
      assert.strictEqual(res.statusCode, 400, `${JSON.stringify(payload)} status code`);
      assert.deepStrictEqual(JSON.parse(res.responseBody), { error: "name is required" }, `${JSON.stringify(payload)} body`);
    }
    assert.strictEqual(await readItemCount(client), before, "count unchanged");
  });

  test("GET /api/items/count equals the length of the items list", async () => {
    const client = new SkyrampClient();
    // Other tests may create items in between, so read until two reads agree around the list.
    await test.expect
      .poll(async () => {
        const c0 = await readItemCount(client);
        const items = await listItems(client);
        const c1 = await readItemCount(client);
        return c0 === c1 ? items.length - c0 : "moved";
      }, { timeout: 15000 })
      .toBe(0);
  });

  test("a created item raises the count by one and a refused create leaves it", async () => {
    const client = new SkyrampClient();
    const name = uniqueSuffix("count");
    const c0 = await readItemCount(client);
    const created = await createItem(client, name);
    assert.strictEqual(created.statusCode, 201, "create status");
    const c1 = await readItemCount(client);
    assert.strictEqual(c1, c0 + 1, "count after create");
    const refused = await createItem(client, "  ");
    assert.strictEqual(refused.statusCode, 400, "blank create status");
    assert.strictEqual(await readItemCount(client), c1, "count after refused create");
  });
});
