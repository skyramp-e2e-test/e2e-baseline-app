// Functional tests for GET /api/items/count: it answers 200 with {"count": <rows in items>},
// as a JSON integer, readable without signing in, in step with GET /api/items.
//
// The app has no route that deletes an item, so the items these tests create stay in the
// items table; each is named "count-<case>-<run-unique suffix>" so it can be found.
import { test, expect } from "@playwright/test";
import { SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";

const URL_BASE = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// These tests read the whole items count; run them one after another within this file.
test.describe.configure({ mode: "serial" });

type Item = { id: number; name: string; created_at: string };

async function readCount(client: SkyrampClient, cookies?: { [name: string]: string }) {
  const response = await client.sendRequest({
    url: URL_BASE,
    path: "/api/items/count",
    method: "GET",
    ...(cookies ? { cookies } : {}),
  });
  expect(response.statusCode).toBe(200);
  expect(response.responseHeaders?.["Content-Type"] ?? response.responseHeaders?.["content-type"]).toContain(
    "application/json",
  );
  return JSON.parse(response.responseBody as string) as { count: unknown };
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({ url: URL_BASE, path: "/api/items", method: "GET" });
  expect(response.statusCode).toBe(200);
  return JSON.parse(response.responseBody as string) as Item[];
}

async function createItem(client: SkyrampClient, name: string): Promise<Item> {
  const response = await client.sendRequest({
    url: URL_BASE,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: { "Content-Type": "application/json" },
  });
  expect(response.statusCode).toBe(201);
  const item = JSON.parse(response.responseBody as string) as Item;
  expect(item.name).toBe(name);
  return item;
}

test("count of an empty items table is the number 0, else the length of the items list", async () => {
  const client = new SkyrampClient();
  const items = await listItems(client);
  const body = await readCount(client);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  // A fresh app has no items: the count is exactly 0. Where earlier runs left items behind,
  // the count is the length of the list instead.
  if (items.length === 0) {
    expect(body).toEqual({ count: 0 });
  } else {
    expect(body.count).toBe(items.length);
  }
});

test("count equals the items list length and grows by one per created item", async () => {
  const client = new SkyrampClient();
  const c0 = (await readCount(client)).count;
  const l0 = await listItems(client);
  expect(c0).toBe(l0.length);

  const nameA = uniqueSuffix("count-a-");
  const nameB = uniqueSuffix("count-b-");
  const a = await createItem(client, nameA);
  const b = await createItem(client, nameB);

  const c1 = (await readCount(client)).count;
  const l1 = await listItems(client);
  expect(c1).toBe((c0 as number) + 2);
  expect(c1).toBe(l1.length);
  expect(l1.filter((i) => i.id === a.id || i.id === b.id).map((i) => i.name)).toEqual([nameA, nameB]);

  // Reading the count changes nothing.
  expect((await readCount(client)).count).toBe(c1);
  expect((await readCount(client)).count).toBe(c1);
});

test("count is a JSON integer, not a string, and the body holds only count", async () => {
  const client = new SkyrampClient();
  await createItem(client, uniqueSuffix("count-int-"));
  const response = await client.sendRequest({ url: URL_BASE, path: "/api/items/count", method: "GET" });
  expect(response.statusCode).toBe(200);
  // The raw body carries a bare number: {"count":N}, never {"count":"N"}.
  expect(response.responseBody).toMatch(/^\{"count":\d+\}$/);
  const body = JSON.parse(response.responseBody as string);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBeGreaterThanOrEqual(1);
  expect(body.count).toBe((await listItems(client)).length);
});

test("a refused create leaves the count unchanged", async () => {
  const client = new SkyrampClient();
  const c0 = (await readCount(client)).count;

  for (const requestBody of [{ name: "   " }, {}, { name: 123 }]) {
    const response = await client.sendRequest({
      url: URL_BASE,
      path: "/api/items",
      method: "POST",
      body: JSON.stringify(requestBody),
      headers: { "Content-Type": "application/json" },
    });
    expect(response.statusCode, `POST /api/items ${JSON.stringify(requestBody)}`).toBe(400);
    expect(JSON.parse(response.responseBody as string)).toEqual({ error: "name is required" });
  }

  expect((await readCount(client)).count).toBe(c0);
});

test("count is readable without signing in and the same when signed in", async () => {
  const client = new SkyrampClient();
  const anonymous = await readCount(client);
  expect(typeof anonymous.count).toBe("number");

  const login = await client.sendRequest({
    url: URL_BASE,
    path: "/login",
    method: "POST",
    // The seeded test user (src/db.js), supplied to the run as its login variables.
    formParams: { email: process.env.SKYRAMP_UI_USERNAME as string, password: process.env.SKYRAMP_UI_PASSWORD as string },
  });
  expect(login.statusCode).toBe(303);
  expect(login.responseHeaders?.["Location"] ?? login.responseHeaders?.["location"]).toBe("/items");
  const session = login.cookies?.["session"];
  expect(session).toBeTruthy();

  const signedIn = await readCount(client, { session: session as string });
  expect(signedIn).toEqual({ count: anonymous.count });
});
