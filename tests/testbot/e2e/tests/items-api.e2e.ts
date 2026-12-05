// Contract tests for GET /api/items, GET /api/items/count and POST /api/items.
// Started from a Skyramp contract draft (skyramp generate contract rest .../api/items --method POST).
// The app has no route that deletes an item, so items these tests create stay; each has a run-unique name.
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { APP_URL, authHeaders, itemCount } from "../support/app-client";

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const unique = (base: string) => `${base}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function postItem(client: SkyrampClient, body: unknown) {
  return client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify(body),
    headers: { ...authHeaders(), "Content-Type": "application/json" },
  });
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const res = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET", headers: authHeaders() });
  expect(res.statusCode).toBe(200);
  return JSON.parse(res.responseBody);
}

test("GET /api/items lists items with id, name and created_at in ascending id order", async () => {
  const client = new SkyrampClient();
  const name = unique("list-probe");
  const created = await postItem(client, { name });
  expect(created.statusCode).toBe(201);
  const createdItem = JSON.parse(created.responseBody);

  const items = await listItems(client);
  expect(Array.isArray(items)).toBe(true);
  for (const item of items) {
    expect(Object.keys(item).sort()).toStrictEqual(["created_at", "id", "name"]);
    expect(typeof item.id).toBe("number");
    expect(typeof item.name).toBe("string");
    expect(item.created_at).toMatch(ISO_TIMESTAMP);
  }
  for (let i = 1; i < items.length; i++) expect(items[i].id).toBeGreaterThan(items[i - 1].id);
  expect(items.filter((i) => i.id === createdItem.id && i.name === name)).toHaveLength(1);
});

test("GET /api/items/count is a number equal to the item list length", async () => {
  const client = new SkyrampClient();
  const res = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET", headers: authHeaders() });
  expect(res.statusCode).toBe(200);
  const body = JSON.parse(res.responseBody);
  expect(Object.keys(body)).toStrictEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  // Other test files may create items meanwhile: read the list on both sides of the count and assert
  // exact equality once no write landed between them.
  let seen = "";
  for (let attempt = 0; attempt < 5; attempt++) {
    const before = (await listItems(client)).length;
    const count = await itemCount(client);
    const after = (await listItems(client)).length;
    seen = `list ${before}/${after}, count ${count}`;
    if (before === after) {
      expect(count).toBe(before);
      return;
    }
  }
  throw new Error(`the item list kept changing around the count: ${seen}`);
});

test("POST /api/items creates an item with a trimmed name", async () => {
  const client = new SkyrampClient();
  const name = unique("probe");
  const expectedItemsPostResponseBody = `{
        "created_at": "2026-12-05T08:00:00.000Z",
        "id": 1,
        "name": "probe-1"
    }`;
  const itemsPostResponse = await postItem(client, { name: `  ${name}  ` });
  expect(itemsPostResponse.statusCode).toBe(201);
  expect(checkSchema(itemsPostResponse, expectedItemsPostResponseBody)).toBe(true);
  const body = JSON.parse(itemsPostResponse.responseBody);
  expect(body.name).toBe(name);
  expect(typeof body.id).toBe("number");
  expect(body.created_at).toMatch(ISO_TIMESTAMP);
  const items = await listItems(client);
  expect(items.filter((i) => i.id === body.id && i.name === name)).toHaveLength(1);
});

test("POST /api/items with truncated JSON is refused 400, not a server error", async ({ request }) => {
  const res = await request.post(`${APP_URL}/api/items`, {
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    data: '{"name":',
  });
  expect(res.status()).toBe(400);
});

test("POST /api/items with an oversized body is refused 413, not a server error", async ({ request }) => {
  const name = unique("oversized") + "x".repeat(200000);
  const res = await request.post(`${APP_URL}/api/items`, {
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    data: JSON.stringify({ name }),
  });
  expect(res.status()).toBe(413);
  const items = await (await request.get(`${APP_URL}/api/items`)).json();
  expect(items.filter((i: { name: string }) => i.name === name)).toHaveLength(0);
});

test("POST /api/items with a NUL character in the name is not a server error", async ({ request }) => {
  const marker = unique("nul");
  const name = `${marker}\u0000byte`;
  const res = await request.post(`${APP_URL}/api/items`, {
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    data: JSON.stringify({ name }),
  });
  expect(res.status()).not.toBe(500);
  const items: Array<{ name: string }> = await (await request.get(`${APP_URL}/api/items`)).json();
  const stored = items.filter((i) => i.name.startsWith(marker));
  if (res.status() === 201) {
    expect(stored).toHaveLength(1);
  } else {
    expect(res.status()).toBe(400);
    expect(stored).toHaveLength(0);
  }
});
