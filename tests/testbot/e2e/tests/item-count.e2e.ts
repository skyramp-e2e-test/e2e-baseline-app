// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count: returns {"count": <integer>}, the number of items stored.
import { test, expect } from "@playwright/test";
import { SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count is a global number: these tests read it before and after their own creates, so they run one at a time.
test.describe.configure({ mode: "serial" });

const client = new SkyrampClient();

async function getCount(cookies?: { [name: string]: string }) {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    ...(cookies ? { cookies } : {}),
  });
  expect(response.statusCode, "GET /api/items/count status").toBe(200);
  const body = JSON.parse(response.responseBody);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count as number;
}

async function createItem(base: string) {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "${base}"
  }`;
  const name = uniqueSuffix(base);
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
  expect(response.statusCode, "POST /api/items status").toBe(201);
  const created = JSON.parse(response.responseBody);
  expect(created.name).toBe(name);
  return created as { id: number; name: string };
}

test("count answers 200 with a JSON object holding only an integer count", async () => {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
  });

  expect(response.statusCode).toBe(200);
  expect(response.responseHeaders["Content-Type"]).toMatch(/^application\/json/);
  const body = JSON.parse(response.responseBody);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBeGreaterThanOrEqual(0);
});

test("count equals the number of items the item list returns", async () => {
  const seeded = await createItem("count-seed");

  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  const count = await getCount();

  expect(itemsGetResponse.statusCode).toBe(200);
  const items = JSON.parse(itemsGetResponse.responseBody) as Array<{ id: number; name: string }>;
  expect(items.map((item) => item.name)).toContain(seeded.name);
  expect(count).toBe(items.length);
});

test("each item created raises the count by exactly one", async () => {
  const before = await getCount();

  await createItem("count-a");
  expect(await getCount()).toBe(before + 1);

  await createItem("count-b");
  expect(await getCount()).toBe(before + 2);
});

test("a create refused for a missing or blank name leaves the count unchanged", async () => {
  const before = await getCount();

  for (const body of ["{}", '{"name": ""}', '{"name": "   "}', '{"name": 123}']) {
    const response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body,
    });
    expect(response.statusCode, `POST /api/items ${body}`).toBe(400);
    expect(JSON.parse(response.responseBody)).toEqual({ error: "name is required" });
  }

  expect(await getCount()).toBe(before);
});

test("count is readable without signing in, and the same when signed in", async () => {
  const anonymous = await getCount();

  const loginResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/login",
    method: "POST",
    formParams: {
      email: process.env.SKYRAMP_UI_USERNAME as string,
      password: process.env.SKYRAMP_UI_PASSWORD as string,
    },
  });
  expect(loginResponse.statusCode).toBe(303);
  expect(loginResponse.responseHeaders["Location"]).toBe("/items");
  const session = loginResponse.cookies?.session;
  expect(session, "session cookie from POST /login").toBeTruthy();

  const signedIn = await getCount({ session: session as string });
  expect(signedIn).toBe(anonymous);
});
