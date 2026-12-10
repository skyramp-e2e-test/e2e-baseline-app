// Started from a Skyramp-generated integration draft (Skyramp v1.3.56), then made to check
// GET /api/items/count: {"count": N}, N the number of items, readable without signing in.
import { expect } from "@playwright/test";
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import type { ResponseV2 } from "@skyramp/skyramp";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

// URL for test requests
const URL_APP = requiredEnv("SKYRAMP_TEST_SERVICE_URL_APP");

type SentResponse = ResponseV2 & {
  statusCode: number;
  responseBody: string;
  responseHeaders: { [name: string]: string };
  cookies?: { [name: string]: string };
};

type Item = { id: number; name: string; created_at: string };

// These tests compare the count with the items list, so they run one at a time.
test.describe.configure({ mode: "serial" });

async function getItems(client: SkyrampClient): Promise<Item[]> {
  const itemsGetResponse = (await client.sendRequest({
    url: URL_APP,
    path: "/api/items",
    method: "GET",
  })) as SentResponse;
  expect(itemsGetResponse.statusCode).toBe(200);
  const items = JSON.parse(itemsGetResponse.responseBody);
  expect(Array.isArray(items)).toBe(true);
  return items as Item[];
}

async function getCountResponse(
  client: SkyrampClient,
  cookies?: { [name: string]: string },
): Promise<SentResponse> {
  return (await client.sendRequest({
    url: URL_APP,
    path: "/api/items/count",
    method: "GET",
    ...(cookies ? { cookies } : {}),
  })) as SentResponse;
}

async function getCount(client: SkyrampClient): Promise<number> {
  const countGetResponse = await getCountResponse(client);
  expect(countGetResponse.statusCode).toBe(200);
  return JSON.parse(countGetResponse.responseBody).count;
}

async function createItem(client: SkyrampClient, name: string): Promise<Item> {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "count-probe"
  }`;
  const itemsPostResponse = (await client.sendRequest({
    url: URL_APP,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name },
  })) as SentResponse;
  expect(itemsPostResponse.statusCode).toBe(201);
  const created = JSON.parse(itemsPostResponse.responseBody) as Item;
  expect(created.name).toBe(name);
  return created;
}

test("anonymous count answers 200 with only count, equal to the items list length", async () => {
  const client = new SkyrampClient();
  const items = await getItems(client);

  const countGetResponse = await getCountResponse(client);
  expect(countGetResponse.statusCode).toBe(200);
  expect(countGetResponse.responseHeaders["Content-Type"]).toMatch(/^application\/json/);
  const body = JSON.parse(countGetResponse.responseBody);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(body.count).toBe(items.length);
});

test("count is a non-negative integer JSON number, not a string", async () => {
  const client = new SkyrampClient();
  const countGetResponse = await getCountResponse(client);
  expect(countGetResponse.statusCode).toBe(200);
  const body = JSON.parse(countGetResponse.responseBody);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBeGreaterThanOrEqual(0);
});

test("each created item raises the count by exactly one", async () => {
  const client = new SkyrampClient();
  const c0 = await getCount(client);

  const first = await createItem(client, uniqueSuffix("count-probe"));
  expect(await getCount(client)).toBe(c0 + 1);

  const second = await createItem(client, uniqueSuffix("count-probe"));
  expect(await getCount(client)).toBe(c0 + 2);

  const items = await getItems(client);
  expect(items.length).toBe(c0 + 2);
  const names = items.map((item) => item.name);
  expect(names).toContain(first.name);
  expect(names).toContain(second.name);
});

test("a refused create leaves the count unchanged", async () => {
  const client = new SkyrampClient();
  const c0 = await getCount(client);

  for (const invalidBody of ["{}", '{"name": ""}', '{"name": "   "}', '{"name": 123}']) {
    const itemsPostResponse = (await client.sendRequest({
      url: URL_APP,
      path: "/api/items",
      method: "POST",
      body: invalidBody,
      headers: { "Content-Type": "application/json" },
    })) as SentResponse;
    expect(itemsPostResponse.statusCode, `status for ${invalidBody}`).toBe(400);
    expect(JSON.parse(itemsPostResponse.responseBody), `body for ${invalidBody}`).toEqual({
      error: "name is required",
    });
  }

  expect(await getCount(client)).toBe(c0);
});

test("reading the count twice returns the same value and leaves the items list unchanged", async () => {
  const client = new SkyrampClient();
  const before = await getItems(client);
  const c1 = await getCount(client);
  const c2 = await getCount(client);
  const after = await getItems(client);

  expect(c1).toBe(before.length);
  expect(c2).toBe(c1);
  expect(after).toEqual(before);
});

test("a signed-in user reads the same count as an anonymous request", async () => {
  const client = new SkyrampClient();
  const loginResponse = (await client.sendRequest({
    url: URL_APP,
    path: "/login",
    method: "POST",
    formParams: {
      email: requiredEnv("SKYRAMP_UI_USERNAME"),
      password: requiredEnv("SKYRAMP_UI_PASSWORD"),
    },
  })) as SentResponse;
  expect(loginResponse.statusCode).toBe(303);
  expect(loginResponse.responseHeaders["Location"]).toBe("/items");
  const session = loginResponse.cookies?.session;
  expect(session, "session cookie from POST /login").toBeTruthy();
  // The cookie really signs the request in, so the count below is read as a signed-in user.
  const meResponse = (await client.sendRequest({
    url: URL_APP,
    path: "/api/me",
    method: "GET",
    cookies: { session: session as string },
  })) as SentResponse;
  expect(meResponse.statusCode).toBe(200);
  expect(JSON.parse(meResponse.responseBody)).toEqual({ email: requiredEnv("SKYRAMP_UI_USERNAME") });

  const signedIn = await getCountResponse(client, { session: session as string });
  const anonymous = await getCountResponse(client);

  expect(signedIn.statusCode).toBe(200);
  expect(anonymous.statusCode).toBe(200);
  const signedInBody = JSON.parse(signedIn.responseBody);
  expect(Object.keys(signedInBody)).toEqual(["count"]);
  expect(signedInBody.count).toBe(JSON.parse(anonymous.responseBody).count);
});
