// GET/POST /api/items and GET /api/items/count.
import { test, expect, APIRequestContext } from "@playwright/test";
import { SkyrampClient } from "@skyramp/skyramp";
import { randomUUID } from "crypto";
import { APP_URL } from "../support/app-session";


type Item = { id: number; name: string; created_at: string };

async function count(request: APIRequestContext): Promise<number> {
  const res = await request.get(`${APP_URL}/api/items/count`);
  expect(res.status()).toBe(200);
  return (await res.json()).count;
}

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${APP_URL}/api/items`);
  expect(res.status()).toBe(200);
  return res.json();
}

test("GET /api/items/count equals the number of listed items", async ({ request }) => {
  const items = await listItems(request);
  const res = await request.get(`${APP_URL}/api/items/count`);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(Object.keys(body)).toEqual(["count"]);
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBe(items.length);
});

test("GET /api/items lists items with id, name and created_at in id order", async ({ request }) => {
  const name = `list-${randomUUID()}`;
  const created = await request.post(`${APP_URL}/api/items`, { data: { name } });
  expect(created.status()).toBe(201);
  const res = await request.get(`${APP_URL}/api/items`);
  expect(res.headers()["content-type"]).toContain("application/json");
  const items: Item[] = await res.json();
  expect(Array.isArray(items)).toBe(true);
  for (const item of items) {
    expect(Number.isInteger(item.id)).toBe(true);
    expect(typeof item.name).toBe("string");
    expect(new Date(item.created_at).toISOString()).toBe(item.created_at);
  }
  for (let i = 1; i < items.length; i++) expect(items[i].id).toBeGreaterThan(items[i - 1].id);
  expect(items.filter((i) => i.name === name)).toHaveLength(1);
});

test("POST /api/items creates a trimmed item that GET /api/items returns", async ({ request }) => {
  const client = new SkyrampClient();
  const name = `spaced-${randomUUID()}`;
  const itemsPostResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name: `  ${name}  ` }),
    headers: { "Content-Type": "application/json" },
  });
  expect(itemsPostResponse.statusCode).toBe(201);
  const body: Item = JSON.parse(itemsPostResponse.responseBody);
  expect(body.name).toBe(name);
  expect(Number.isInteger(body.id)).toBe(true);
  expect(new Date(body.created_at).toISOString()).toBe(body.created_at);
  const stored = (await listItems(request)).filter((i) => i.id === body.id);
  expect(stored).toEqual([{ id: body.id, name, created_at: body.created_at }]);
});

test("POST /api/items without a usable name answers 400 and stores nothing", async ({ request }) => {
  const c0 = await count(request);
  for (const data of [{}, { name: "" }, { name: "   " }, { name: null }, { name: 123 }, { name: ["x"] }]) {
    const res = await request.post(`${APP_URL}/api/items`, { data });
    expect(res.status(), JSON.stringify(data)).toBe(400);
    expect(await res.json(), JSON.stringify(data)).toEqual({ error: "name is required" });
  }
  expect(await count(request)).toBe(c0);
});

test("POST /api/items with malformed or non-object JSON answers 400", async ({ request }) => {
  const c0 = await count(request);
  for (const raw of ['{"name":', '"str"', "5", "null"]) {
    const res = await request.post(`${APP_URL}/api/items`, {
      headers: { "Content-Type": "application/json" },
      data: raw,
    });
    expect.soft(res.status(), `body ${raw}`).toBe(400);
  }
  expect(await count(request)).toBe(c0);
});

test("POST /api/items with a JSON body over 100kb answers 413", async ({ request }) => {
  const c0 = await count(request);
  const raw = Buffer.from(JSON.stringify({ name: "x".repeat(200000) }));
  const res = await request.post(`${APP_URL}/api/items`, { headers: { "Content-Type": "application/json" }, data: raw });
  expect(res.status()).toBe(413);
  expect(await count(request)).toBe(c0);
});

test("POST /api/items with a NUL in the name is refused or stored exactly, never a server error", async ({ request }) => {
  const attempts: Array<{ label: string; send: () => Promise<import("@playwright/test").APIResponse> }> = [
    { label: "json", send: () => request.post(`${APP_URL}/api/items`, { data: { name: "a\u0000b" } }) },
    {
      label: "form",
      send: () =>
        request.post(`${APP_URL}/api/items`, {
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          data: "name=a%00b",
        }),
    },
  ];
  for (const { label, send } of attempts) {
    const c0 = await count(request);
    const res = await send();
    expect.soft([400, 201], `${label}: status ${res.status()}`).toContain(res.status());
    if (res.status() === 201) {
      const body: Item = await res.json();
      expect.soft((await listItems(request)).filter((i) => i.id === body.id).map((i) => i.name)).toEqual(["a\u0000b"]);
    } else {
      expect.soft(await count(request), label).toBe(c0);
    }
  }
});
