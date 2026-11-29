// Contract tests for GET /api/items/count: the count is the number of items stored,
// the same number GET /api/items lists.
import { test, expect } from "@playwright/test";
const { SkyrampClient, uniqueSuffix } = require("@skyramp/skyramp");

const URL_APP = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
const client = new SkyrampClient();

function header(response: any, name: string): string | undefined {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  if (key === undefined) return undefined;
  const value = headers[key];
  return Array.isArray(value) ? value.join(", ") : String(value);
}

async function getCount(): Promise<{ status: number; contentType?: string; body: any }> {
  const response = await client.sendRequest({
    url: URL_APP,
    path: "/api/items/count",
    method: "GET",
    headers: {},
  });
  return {
    status: response.statusCode,
    contentType: header(response, "content-type"),
    body: JSON.parse(response.responseBody),
  };
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
  const response = await client.sendRequest({
    url: URL_APP,
    path: "/api/items",
    method: "GET",
    headers: {},
  });
  expect(response.statusCode).toBe(200);
  const body = JSON.parse(response.responseBody);
  expect(Array.isArray(body)).toBe(true);
  return body;
}

async function createItem(name: string): Promise<{ id: number; name: string }> {
  const response = await client.sendRequest({
    url: URL_APP,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: { "Content-Type": "application/json" },
  });
  expect(response.statusCode).toBe(201);
  const body = JSON.parse(response.responseBody);
  expect(body.name).toBe(name);
  return body;
}

test("count answers 200 JSON whose integer count equals the number of items listed", async () => {
  const items = await listItems();
  const count = await getCount();

  expect(count.status).toBe(200);
  expect(count.contentType).toContain("application/json");
  expect(typeof count.body.count).toBe("number");
  expect(Number.isInteger(count.body.count)).toBe(true);
  expect(count.body).toEqual({ count: items.length });
});

test("count of a non-empty table is the number of items, not one more", async () => {
  const created = await createItem(uniqueSuffix("count-probe-"));
  const items = await listItems();
  expect(items.map((i) => i.name)).toContain(created.name);

  const count = await getCount();
  expect(count.status).toBe(200);
  expect(count.body.count).toBe(items.length);
});

test("creating an item increases the count by exactly one", async () => {
  const before = await getCount();
  expect(before.status).toBe(200);

  const created = await createItem(uniqueSuffix("count-test-"));

  const after = await getCount();
  expect(after.status).toBe(200);
  const items = await listItems();
  expect(items.filter((i) => i.name === created.name)).toHaveLength(1);

  expect(after.body.count).toBe(before.body.count + 1);
  expect(after.body.count).toBe(items.length);
});

test("a rejected item creation leaves the count unchanged", async () => {
  const before = await getCount();
  expect(before.status).toBe(200);

  const missingName = await client.sendRequest({
    url: URL_APP,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({}),
    headers: { "Content-Type": "application/json" },
  });
  expect(missingName.statusCode).toBe(400);
  expect(JSON.parse(missingName.responseBody)).toEqual({ error: "name is required" });

  const blankName = await client.sendRequest({
    url: URL_APP,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name: "   " }),
    headers: { "Content-Type": "application/json" },
  });
  expect(blankName.statusCode).toBe(400);
  expect(JSON.parse(blankName.responseBody)).toEqual({ error: "name is required" });

  const after = await getCount();
  expect(after.status).toBe(200);
  const items = await listItems();

  expect(after.body.count).toBe(before.body.count);
  expect(after.body.count).toBe(items.length);
});
