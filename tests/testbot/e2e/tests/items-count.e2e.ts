// Started from a Skyramp v1.3.56 integration draft (POST /api/items, GET /api/items, GET /api/items/count).
import { test, expect } from "@playwright/test";
import { SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

type Item = { id: number; name: string; created_at: string };

async function createItem(client: SkyrampClient, name: string): Promise<Item> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: { ...authHeaders(), "Content-Type": "application/json" },
  });
  expect(response.statusCode, "POST /api/items status").toBe(201);
  const item = JSON.parse(response.responseBody) as Item;
  expect(item.name).toBe(name);
  return item;
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  expect(response.statusCode, "GET /api/items status").toBe(200);
  const body = JSON.parse(response.responseBody);
  expect(Array.isArray(body), "GET /api/items returns an array").toBe(true);
  return body as Item[];
}

async function readCount(client: SkyrampClient, headers: Record<string, string> = authHeaders()): Promise<number> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers,
  });
  expect(response.statusCode, "GET /api/items/count status").toBe(200);
  const body = JSON.parse(response.responseBody);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count, "count is a JSON number, not a string").toBe("number");
  expect(Number.isInteger(body.count), "count is an integer").toBe(true);
  return body.count;
}

test("count equals the number of items the list returns", async () => {
  const client = new SkyrampClient();
  const a = await createItem(client, uniqueSuffix("count-a"));
  const b = await createItem(client, uniqueSuffix("count-b"));
  const f1 = await createItem(client, uniqueSuffix("f1-probe"));

  const items = await listItems(client);
  expect(items.map((i) => i.id)).toEqual(expect.arrayContaining([a.id, b.id, f1.id]));
  const count = await readCount(client);

  expect(count).toBe(items.length);
});

test("creating an item raises the count by exactly one", async () => {
  const client = new SkyrampClient();
  const before = await readCount(client);
  await createItem(client, uniqueSuffix("count-inc"));
  const after = await readCount(client);
  expect(after).toBe(before + 1);
});

test("a rejected create leaves the count unchanged", async () => {
  const client = new SkyrampClient();
  const before = await readCount(client);
  const itemsBefore = await listItems(client);

  for (const body of [{}, { name: "   " }]) {
    const response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: JSON.stringify(body),
      headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
    expect(response.statusCode, `POST /api/items ${JSON.stringify(body)} status`).toBe(400);
    expect(JSON.parse(response.responseBody)).toEqual({ error: "name is required" });
  }

  expect(await readCount(client)).toBe(before);
  expect(await listItems(client)).toEqual(itemsBefore);
});

test("count is readable without signing in", async () => {
  const client = new SkyrampClient();
  // No Cookie and no Authorization header, as for GET /api/items.
  const count = await readCount(client, {});
  const items = await listItems(client);
  expect(count).toBeGreaterThanOrEqual(0);
  expect(items.length).toBeGreaterThanOrEqual(0);
});

test("reading the count changes nothing", async () => {
  const client = new SkyrampClient();
  const itemsBefore = await listItems(client);
  const first = await readCount(client);
  const second = await readCount(client);
  const itemsAfter = await listItems(client);

  expect(second).toBe(first);
  expect(itemsAfter).toEqual(itemsBefore);
});

test("items list still returns the item array beside the count route", async () => {
  const client = new SkyrampClient();
  const name = uniqueSuffix("list-item");
  const created = await createItem(client, name);

  const items = await listItems(client);
  const found = items.filter((i) => i.name === name);
  expect(found).toHaveLength(1);
  expect(found[0]).toEqual({ id: created.id, name, created_at: created.created_at });
  expect(Object.keys(found[0]).sort()).toEqual(["created_at", "id", "name"]);
});
