// Started from a Skyramp contract draft for GET /api/items/count.
import { test, checkSchema } from "@skyramp/skyramp";
import type { SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { body, createItem, listItems, newClient, send, unique } from "../support/http";

const expectedCountGetResponseBody = `{
  "count": 5
}`;

async function getCount(client: SkyrampClient): Promise<number> {
  const countGetResponse = await send(client, "GET", "/api/items/count");
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  assert.ok(checkSchema(countGetResponse, expectedCountGetResponseBody), "schema should match");
  const { count } = body(countGetResponse);
  assert.ok(Number.isInteger(count), "count is an integer");
  return count;
}

/**
 * The count and the list length read together. Other test files may create items at the same time, so the pair is
 * read again until the list is the same before and after the count.
 */
async function countAndListed(client: SkyrampClient): Promise<{ count: number; listed: number }> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const before = (await listItems(client)).length;
    const count = await getCount(client);
    const after = (await listItems(client)).length;
    if (before === after) return { count, listed: after };
  }
  throw new Error("the items list kept changing while the count was read");
}

test.describe("GET /api/items/count", () => {
  test("equals the number of listed items, not one more", async () => {
    const client = newClient();
    const created = await createItem(client, unique("count-cp1"));
    assert.strictEqual(created.statusCode, 201, "seed item created");

    const { count, listed } = await countAndListed(client);
    assert.strictEqual(count, listed, "count equals the number of listed items");
    assert.notStrictEqual(count, listed + 1, "count is not the number of listed items plus one");
  });

  test("rises by exactly one when an item is created and then equals the list length", async () => {
    const client = newClient();
    const { count: before } = await countAndListed(client);
    const created = await createItem(client, unique("count-cp2"));
    assert.strictEqual(created.statusCode, 201, "item created");
    const { count: after, listed } = await countAndListed(client);
    assert.strictEqual(after, before + 1, "count rises by exactly one");
    assert.strictEqual(after, listed, "count equals the number of listed items");
  });

  test("read on its own equals the number of listed items", async () => {
    const client = newClient();
    const { count, listed } = await countAndListed(client);
    assert.strictEqual(typeof count, "number", "count is a number");
    assert.strictEqual(count, listed, "count equals the number of listed items");
  });

  test("equals the number of listed items after a create", async () => {
    const client = newClient();
    const name = unique("count-cp4");
    const created = await createItem(client, name);
    assert.strictEqual(created.statusCode, 201, "item created");
    const { count: after, listed } = await countAndListed(client);
    assert.ok((await listItems(client)).some((item) => item.name === name), "the created item is listed");
    assert.strictEqual(after, listed, "count equals the number of listed items after the create");
  });

  test("a refused create leaves the count unchanged", async () => {
    const client = newClient();
    const before = await countAndListed(client);
    const refused = await send(client, "POST", "/api/items", { body: { name: "   " } });
    assert.strictEqual(refused.statusCode, 400, "create refused");
    assert.deepStrictEqual(body(refused), { error: "name is required" });
    const after = await countAndListed(client);
    // Items other test files add meanwhile show in the list too; the refused create adds none.
    const addedElsewhere = after.listed - before.listed;
    assert.strictEqual(after.count, before.count + addedElsewhere, "count unchanged after a refused create");
  });
});
