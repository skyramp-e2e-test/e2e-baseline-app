// Contract tests for GET /api/items/count: it answers {"count": N}, N being the number of items GET /api/items lists.
// The app has no route to delete items, so the items these tests create stay; they are named count-seed-<uuid> and
// count-a-<uuid> / count-b-<uuid> so they can be found.
import { test, expect } from "@playwright/test";
import { randomUUID } from "crypto";
import { SkyrampClient } from "@skyramp/skyramp";

const BASE_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// The count is read against the whole items table, so these tests must not interleave with each other.
test.describe.configure({ mode: "serial" });

const client = new SkyrampClient();

async function getCount(headers?: { [name: string]: string }) {
  const response = await client.sendRequest({
    url: BASE_URL,
    path: "/api/items/count",
    method: "GET",
    headers,
  });
  return response;
}

async function readCount(): Promise<number> {
  const response = await getCount();
  expect(response.statusCode).toBe(200);
  const body = JSON.parse(response.responseBody as string);
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
  const response = await client.sendRequest({ url: BASE_URL, path: "/api/items", method: "GET" });
  expect(response.statusCode).toBe(200);
  const items = JSON.parse(response.responseBody as string);
  expect(Array.isArray(items)).toBe(true);
  return items;
}

async function createItem(name: string) {
  const response = await client.sendRequest({
    url: BASE_URL,
    path: "/api/items",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  expect(response.statusCode).toBe(201);
  const created = JSON.parse(response.responseBody as string);
  expect(created.name).toBe(name);
  return created;
}

test("count answers 200 with only an integer count equal to the items list length", async () => {
  const seeds = [`count-seed-${randomUUID()}`, `count-seed-${randomUUID()}`];
  for (const name of seeds) await createItem(name);

  const response = await getCount();
  const items = await listItems();

  expect(response.statusCode).toBe(200);
  const headers = response.responseHeaders as { [name: string]: string };
  const contentType = Object.entries(headers).find(([k]) => k.toLowerCase() === "content-type")?.[1];
  expect(contentType).toContain("application/json");
  const body = JSON.parse(response.responseBody as string);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBe(items.length);
  // The seeded items are among those counted.
  for (const name of seeds) expect(items.map((i) => i.name)).toContain(name);
  expect(body.count).toBeGreaterThanOrEqual(2);
});

test("count rises by one per created item and reading it does not change it", async () => {
  const c0 = await readCount();

  await createItem(`count-a-${randomUUID()}`);
  const c1 = await readCount();
  expect(c1).toBe(c0 + 1);

  for (let i = 0; i < 3; i++) await createItem(`count-b-${randomUUID()}`);
  const c2 = await readCount();
  expect(c2).toBe(c0 + 4);
  expect(c2).toBe((await listItems()).length);

  expect(await readCount()).toBe(c2);
  expect(await readCount()).toBe(c2);
});

test("count is unchanged by creates that POST /api/items rejects", async () => {
  const c0 = await readCount();
  const rejected = ["{}", '{"name":""}', '{"name":"   "}', '{"name":123}', '{"name":null}'];
  for (const body of rejected) {
    const response = await client.sendRequest({
      url: BASE_URL,
      path: "/api/items",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
    expect(response.statusCode, `POST /api/items ${body}`).toBe(400);
    expect(JSON.parse(response.responseBody as string)).toEqual({ error: "name is required" });
    expect(await readCount(), `count after POST /api/items ${body}`).toBe(c0);
  }
});

test("count is public and the same with a session cookie or an invalid one", async () => {
  const anonymous = await getCount();
  expect(anonymous.statusCode).toBe(200);
  const n = JSON.parse(anonymous.responseBody as string).count;
  expect(Number.isInteger(n)).toBe(true);

  const login = await client.sendRequest({
    url: BASE_URL,
    path: "/login",
    method: "POST",
    formParams: {
      email: process.env.SKYRAMP_UI_USERNAME as string,
      password: process.env.SKYRAMP_UI_PASSWORD as string,
    },
  });
  expect(login.statusCode).toBe(303);
  const session = (login.cookies as { [name: string]: string } | undefined)?.session;
  expect(session, "POST /login sets the session cookie").toBeTruthy();

  const signedIn = await getCount({ Cookie: `session=${session}` });
  expect(signedIn.statusCode).toBe(200);
  expect(JSON.parse(signedIn.responseBody as string)).toEqual({ count: n });

  const bogus = await getCount({ Cookie: "session=bogus" });
  expect(bogus.statusCode).toBe(200);
  expect(JSON.parse(bogus.responseBody as string)).toEqual({ count: n });
});
