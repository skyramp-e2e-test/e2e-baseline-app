// The items API: list, create, refusal of a missing name, and the count.
// The app has no route that deletes an item, so the items these tests create stay; each is named probe-<unique>.
import { test, expect } from "@playwright/test";
import { SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import { APP_URL, authHeaders, json } from "./api-client";

async function getCount(client: SkyrampClient): Promise<number> {
  const countGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET", headers: authHeaders() });
  expect(countGetResponse.statusCode).toBe(200);
  return json(countGetResponse).count;
}

async function getItems(client: SkyrampClient): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const itemsGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET", headers: authHeaders() });
  expect(itemsGetResponse.statusCode).toBe(200);
  expect(itemsGetResponse.responseHeaders?.["Content-Type"]).toContain("application/json");
  return json(itemsGetResponse);
}

/** The count and the list read together, retried until no other test's create falls between the reads. */
async function snapshot(client: SkyrampClient) {
  let result: { count: number; items: Array<{ id: number; name: string; created_at: string }> } | undefined;
  await expect
    .poll(async () => {
      const count = await getCount(client);
      const items = await getItems(client);
      const countAgain = await getCount(client);
      result = { count, items };
      return count === countAgain && items.length === count;
    }, { timeout: 15000 })
    .toBe(true);
  return result!;
}

/** Items in `after` that are not in `before`. */
function added(before: Array<{ id: number }>, after: Array<{ id: number; name: string }>) {
  const ids = new Set(before.map((item) => item.id));
  return after.filter((item) => !ids.has(item.id));
}

async function createItem(client: SkyrampClient, name: string) {
  const itemsPostRequestBody = `{
    "name": "probe-1"
  }`;
  return client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    headers: authHeaders(),
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
}

test.describe("GET /api/items", () => {
  test("returns a JSON array of {id, name, created_at} ordered by id", async () => {
    const client = new SkyrampClient();
    // Make sure the list has at least one item to check the shape of.
    expect((await createItem(client, uniqueSuffix("probe"))).statusCode).toBe(201);
    const items = await getItems(client);
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(["created_at", "id", "name"]);
      expect(typeof item.id).toBe("number");
      expect(typeof item.name).toBe("string");
      expect(new Date(item.created_at).toISOString()).toBe(item.created_at);
    }
    for (let i = 1; i < items.length; i++) {
      expect(items[i].id).toBeGreaterThan(items[i - 1].id);
    }
  });
});

test.describe("POST /api/items", () => {
  test("creates an item with the trimmed name and lists it", async () => {
    const client = new SkyrampClient();
    const name = uniqueSuffix("probe");
    const itemsPostResponse = await createItem(client, `  ${name}  `);
    expect(itemsPostResponse.statusCode).toBe(201);
    const created = json(itemsPostResponse);
    expect(Object.keys(created).sort()).toEqual(["created_at", "id", "name"]);
    expect(created.name).toBe(name);
    expect(Number.isInteger(created.id)).toBe(true);
    const items = await getItems(client);
    expect(items).toContainEqual({ id: created.id, name, created_at: created.created_at });
  });

  test("refuses a body without a usable name with 400 and stores nothing", async () => {
    const client = new SkyrampClient();
    for (const body of ["{}", '{"name": ""}', '{"name": "   "}', '{"name": 123}', '{"name": null}']) {
      const before = await snapshot(client);
      const itemsPostResponse = await client.sendRequest({
        url: APP_URL,
        path: "/api/items",
        method: "POST",
        headers: authHeaders(),
        body,
      });
      expect(itemsPostResponse.statusCode, body).toBe(400);
      expect(json(itemsPostResponse), body).toStrictEqual({ error: "name is required" });
      // Other tests may create items at the same time, all named probe-*: the count is unchanged apart from theirs.
      const after = await snapshot(client);
      const others = added(before.items, after.items);
      expect(others.filter((item) => !item.name.startsWith("probe")), body).toEqual([]);
      expect(after.count, body).toBe(before.count + others.length);
    }
  });

  // The Skyramp client refuses to send a malformed JSON body, so this uses Playwright's request context.
  test("answers a malformed JSON body with a 400 client error, not a server error", async ({ request }) => {
    const client = new SkyrampClient();
    const before = await snapshot(client);
    const response = await request.post(`${APP_URL}/api/items`, {
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      data: '{"name": ',
    });
    expect(response.status()).toBe(400);
    const after = await snapshot(client);
    const others = added(before.items, after.items);
    expect(others.filter((item) => !item.name.startsWith("probe"))).toEqual([]);
    expect(after.count).toBe(before.count + others.length);
  });
});

test.describe("GET /api/items/count", () => {
  test("matches the list and rises by one after a create", async () => {
    const client = new SkyrampClient();
    const before = await snapshot(client);
    expect(Number.isInteger(before.count)).toBe(true);
    expect(before.count).toBe(before.items.length);
    const name = uniqueSuffix("probe");
    const itemsPostResponse = await createItem(client, name);
    expect(itemsPostResponse.statusCode).toBe(201);
    const after = await snapshot(client);
    const newItems = added(before.items, after.items);
    expect(newItems.map((item) => item.name)).toContain(name);
    // Items other tests created meanwhile are counted too; apart from them the count rose by exactly one.
    const others = newItems.filter((item) => item.name !== name);
    expect(after.count - others.length).toBe(before.count + 1);
    expect(after.count).toBe(after.items.length);
  });
});
