// Contract tests for the items API: name trimming on POST /api/items (EWA-7 AC1)
// and the GET /api/items/count endpoint.
import { randomUUID } from "crypto";
import { test, expect } from "@skyramp/skyramp";
import type { APIRequestContext } from "@playwright/test";

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// Items created here are named with this prefix; the app has no delete route,
// so .skyramp/cleanup/delete-test-items.sh removes them.
const unique = (label: string) => `tb-${label}-${randomUUID()}`;

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

type Item = { id: number; name: string; created_at: string };

async function readCount(request: APIRequestContext): Promise<number> {
  const res = await request.get(`${baseUrl}/api/items/count`, { headers: authHeaders() });
  expect(res.status()).toBe(200);
  const body = await res.json();
  return body.count;
}

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`, { headers: authHeaders() });
  expect(res.status()).toBe(200);
  return res.json();
}

async function postItem(request: APIRequestContext, data: unknown) {
  return request.post(`${baseUrl}/api/items`, { headers: authHeaders(), data });
}

test.describe("POST /api/items trims the item name", () => {
  test("saves a name sent with surrounding spaces without them (EWA-7 AC1)", async ({ request }) => {
    const name = unique("trim");
    const res = await postItem(request, { name: `   ${name}   ` });
    expect(res.status()).toBe(201);
    const created: Item = await res.json();
    expect(created.name).toBe(name);
    expect(typeof created.id).toBe("number");

    const stored = (await listItems(request)).filter((i) => i.id === created.id);
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe(name);
  });

  test("removes surrounding tabs and newlines but keeps inner spaces (EWA-7 AC1)", async ({ request }) => {
    const inner = `tb-inner  ${randomUUID()}`;
    const res = await postItem(request, { name: `\t  ${inner} \n` });
    expect(res.status()).toBe(201);
    const created: Item = await res.json();
    expect(created.name).toBe(inner);

    const stored = (await listItems(request)).filter((i) => i.id === created.id);
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe(inner);
  });

  test("saves a name with no surrounding spaces unchanged (EWA-7 AC1)", async ({ request }) => {
    const name = unique("plain");
    const res = await postItem(request, { name });
    expect(res.status()).toBe(201);
    const created: Item = await res.json();
    expect(created.name).toBe(name);

    const stored = (await listItems(request)).filter((i) => i.id === created.id);
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe(name);
  });

  test("refuses a name of only spaces and saves nothing (EWA-7 AC1)", async ({ request }) => {
    const countBefore = await readCount(request);
    const lengthBefore = (await listItems(request)).length;

    const res = await postItem(request, { name: "     " });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: "name is required" });

    expect(await readCount(request)).toBe(countBefore);
    expect((await listItems(request)).length).toBe(lengthBefore);
  });
});

test.describe("GET /api/items/count", () => {
  test("answers 200 with JSON {count} equal to the number of listed items", async ({ request }) => {
    const res = await request.get(`${baseUrl}/api/items/count`, { headers: authHeaders() });
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");
    const body = await res.json();
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);

    const items = await listItems(request);
    expect(body.count).toBe(items.length);
  });

  test("goes up by exactly one for each item added", async ({ request }) => {
    const c0 = await readCount(request);

    const first = await postItem(request, { name: unique("cnt") });
    expect(first.status()).toBe(201);
    expect(await readCount(request)).toBe(c0 + 1);

    const second = await postItem(request, { name: unique("cnt") });
    expect(second.status()).toBe(201);
    const c2 = await readCount(request);
    expect(c2).toBe(c0 + 2);
    expect(c2).toBe((await listItems(request)).length);
  });

  test("does not change when an add is refused", async ({ request }) => {
    const before = await readCount(request);

    const missing = await postItem(request, {});
    expect(missing.status()).toBe(400);
    const empty = await postItem(request, { name: "" });
    expect(empty.status()).toBe(400);
    const nonString = await postItem(request, { name: 123 });
    expect(nonString.status()).toBe(400);

    expect(await readCount(request)).toBe(before);
  });

  test("reading the count changes nothing", async ({ request }) => {
    const listBefore = await listItems(request);
    const first = await readCount(request);
    const second = await readCount(request);
    const listAfter = await listItems(request);

    expect(second).toBe(first);
    expect(listAfter).toEqual(listBefore);
    expect(first).toBe(listBefore.length);
  });

  test("is readable without signing in and gives the same count when signed in", async ({ playwright }) => {
    const anonymous = await playwright.request.newContext();
    const anon = await anonymous.get(`${baseUrl}/api/items/count`);
    expect(anon.status()).toBe(200);
    const anonBody = await anon.json();
    expect(Number.isInteger(anonBody.count)).toBe(true);
    await anonymous.dispose();

    const signedIn = await playwright.request.newContext();
    const login = await signedIn.post(`${baseUrl}/login`, {
      form: {
        email: process.env.SKYRAMP_UI_USERNAME as string,
        password: process.env.SKYRAMP_UI_PASSWORD as string,
      },
      maxRedirects: 0,
    });
    expect(login.status()).toBe(303);
    expect(login.headers()["location"]).toBe("/items");
    const me = await signedIn.get(`${baseUrl}/api/me`);
    expect(me.status()).toBe(200);

    const authed = await signedIn.get(`${baseUrl}/api/items/count`);
    expect(authed.status()).toBe(200);
    expect(await authed.json()).toEqual({ count: anonBody.count });
    await signedIn.dispose();
  });
});
