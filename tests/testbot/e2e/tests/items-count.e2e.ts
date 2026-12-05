// Functional tests for GET /api/items/count: the number of stored items, as JSON {"count": <integer>}.
// Started from a Skyramp integration draft (GET count, two POST /api/items, GET count, GET /api/items).
//
// The app has no route that deletes an item, so the items these tests create stay in the database;
// their names start with "count-a-" / "count-b1-" / "count-b2-" and end in a run-unique suffix.
// The count is compared with the whole list and with an exact earlier value, as the plan states, so the
// tests in this file run one after another and expect no other writers to items in parallel.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

test.describe.configure({ mode: "serial" });

type SkyrampResponse = {
  statusCode: number;
  responseBody: string;
  responseHeaders?: { [headerName: string]: string };
};

// Definition of authentication header
function authHeaders(): { [headerName: string]: string } {
  const headers: { [headerName: string]: string } = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

function header(response: SkyrampResponse, name: string): string | undefined {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : String(headers[key]);
}

async function getCount(client: SkyrampClient, headers: { [headerName: string]: string }): Promise<SkyrampResponse> {
  return (await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers: headers,
  })) as SkyrampResponse;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
  const response = (await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  })) as SkyrampResponse;
  assert.strictEqual(response.statusCode, 200, "status code");
  const items = JSON.parse(response.responseBody);
  assert.ok(Array.isArray(items), "GET /api/items returns an array");
  return items;
}

async function createItem(client: SkyrampClient, base: string): Promise<{ id: number; name: string }> {
  const name = uniqueSuffix(base);
  const response = (await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name: base }),
    headers: authHeaders(),
    dataOverride: { name },
  })) as SkyrampResponse;
  assert.strictEqual(response.statusCode, 201, "status code");
  const created = JSON.parse(response.responseBody);
  assert.strictEqual(created.name, name);
  return created;
}

test("count equals the number of items GET /api/items returns, as an integer", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  await createItem(client, "count-a");
  const items = await listItems(client);

  const countGetResponse = await getCount(client, authHeaders());
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  expect(header(countGetResponse, "content-type")).toContain("application/json");
  const body = JSON.parse(countGetResponse.responseBody);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBe(items.length);
});

test("each item created through POST /api/items raises the count by exactly one", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const countGetResponse = await getCount(client, authHeaders());
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  const c0 = JSON.parse(countGetResponse.responseBody).count;

  const first = await createItem(client, "count-b1");
  const second = await createItem(client, "count-b2");

  const countGet1Response = await getCount(client, authHeaders());
  assert.strictEqual(countGet1Response.statusCode, 200, "status code");
  const c1 = JSON.parse(countGet1Response.responseBody).count;
  expect(c1).toBe(c0 + 2);

  const items = await listItems(client);
  expect(items.map((item) => item.name)).toEqual(expect.arrayContaining([first.name, second.name]));
  expect(c1).toBe(items.length);
});

test("a refused POST /api/items does not change the count", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const countGetResponse = await getCount(client, authHeaders());
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  const c0 = JSON.parse(countGetResponse.responseBody).count;

  for (const refusedBody of ["{}", '{"name":""}', '{"name":"   "}']) {
    const refused = (await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: refusedBody,
      headers: authHeaders(),
    })) as SkyrampResponse;
    expect(refused.statusCode, `status for ${refusedBody}`).toBe(400);
    expect(JSON.parse(refused.responseBody), `body for ${refusedBody}`).toEqual({ error: "name is required" });
  }

  const countGet1Response = await getCount(client, authHeaders());
  assert.strictEqual(countGet1Response.statusCode, 200, "status code");
  expect(JSON.parse(countGet1Response.responseBody).count).toBe(c0);
});

test("the count is readable without signing in, the same as with a session", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  // Sign in as the app's user to get its signed session cookie.
  const form = new URLSearchParams({
    email: process.env.SKYRAMP_UI_USERNAME ?? "",
    password: process.env.SKYRAMP_UI_PASSWORD ?? "",
  });
  const login = await fetch(`${URL_localhost}/login`, { method: "POST", body: form, redirect: "manual" });
  expect(login.status).toBe(303);
  const sessionCookie = (login.headers.get("set-cookie") || "").split(";")[0];
  expect(sessionCookie).toMatch(/^session=.+/);

  const anonymous = await getCount(client, {});
  const signedIn = await getCount(client, { Cookie: sessionCookie });

  expect(anonymous.statusCode).toBe(200);
  const anonymousBody = JSON.parse(anonymous.responseBody);
  expect(Number.isInteger(anonymousBody.count)).toBe(true);
  expect(signedIn.statusCode).toBe(200);
  expect(anonymousBody).toEqual(JSON.parse(signedIn.responseBody));
});
