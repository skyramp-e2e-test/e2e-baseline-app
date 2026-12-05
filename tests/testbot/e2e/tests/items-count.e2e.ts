// Functional tests of GET /api/items/count against the running app.
// Started from a Skyramp integration draft (Skyramp v1.3.56); the requests go through Skyramp's client.
import { test, expect } from "@playwright/test";
import { SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Headers = { [name: string]: string };

function authHeaders(): Headers {
  // Definition of authentication header
  const headers: Headers = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

function parseBody(response: { responseBody?: string }): any {
  return JSON.parse(response.responseBody ?? "");
}

function header(response: { responseHeaders?: Headers }, name: string): string {
  const headers = response.responseHeaders ?? {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? String(headers[key]) : "";
}

async function listItems(client: SkyrampClient, headers: Headers): Promise<Array<{ id: number; name: string }>> {
  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
    headers: headers,
  });
  expect(itemsGetResponse.statusCode, "GET /api/items status").toBe(200);
  const items = parseBody(itemsGetResponse);
  expect(Array.isArray(items), "GET /api/items answers an array").toBe(true);
  return items;
}

async function readCount(client: SkyrampClient, headers: Headers) {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers: headers,
  });
  return countGetResponse;
}

async function readCountValue(client: SkyrampClient, headers: Headers): Promise<number> {
  const countGetResponse = await readCount(client, headers);
  expect(countGetResponse.statusCode, "GET /api/items/count status").toBe(200);
  const body = parseBody(countGetResponse);
  expect(Number.isInteger(body.count), "count is a JSON integer").toBe(true);
  return body.count;
}

// Signs in as the seeded test user through POST /login and returns its session cookie (name=value).
async function signInCookie(): Promise<string> {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must hold the test user's sign-in");
  }
  const response = await fetch(`${URL_localhost}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ email, password }).toString(),
    redirect: "manual",
  });
  const setCookie = response.headers.getSetCookie().find((c) => c.startsWith("session="));
  expect(setCookie, "POST /login sets a session cookie").toBeTruthy();
  return setCookie!.split(";")[0];
}

test("count answers 200 with a JSON integer equal to the number of items listed", async () => {
  const client = new SkyrampClient();
  const headers = authHeaders();

  const items = await listItems(client, headers);

  const countGetResponse = await readCount(client, headers);
  expect(countGetResponse.statusCode).toBe(200);
  expect(header(countGetResponse, "content-type")).toContain("application/json");
  const body = parseBody(countGetResponse);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBe(items.length);

  // A repeated read with no writes in between gives the same value.
  const again = await readCountValue(client, headers);
  expect(again).toBe(body.count);
});

test("count is not one more than the number of items listed", async () => {
  const client = new SkyrampClient();
  const headers = authHeaders();

  const items = await listItems(client, headers);
  const count = await readCountValue(client, headers);

  expect(count).not.toBe(items.length + 1);
  expect(count).toBe(items.length);
});

test("count rises by exactly one after an item is created", async () => {
  const client = new SkyrampClient();
  const headers = authHeaders();

  const c0 = await readCountValue(client, headers);

  // Request Body
  const itemsPostRequestBody = `{
        "name": "count-probe-x"
    }`;
  const probeName = uniqueSuffix("count-probe");

  // Execute Request
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    headers: { ...headers, "Content-Type": "application/json" },
    dataOverride: { name: probeName },
  });
  expect(itemsPostResponse.statusCode).toBe(201);
  const created = parseBody(itemsPostResponse);
  expect(created.name).toBe(probeName);

  const c1 = await readCountValue(client, headers);
  const items = await listItems(client, headers);

  expect(items.filter((item) => item.name === probeName).map((item) => item.id)).toEqual([created.id]);
  expect(c1).toBe(c0 + 1);
  expect(c1).toBe(items.length);
});

test("count is unchanged after an item without a name is refused", async () => {
  const client = new SkyrampClient();
  const headers = { ...authHeaders(), "Content-Type": "application/json" };

  const c0 = await readCountValue(client, headers);

  // Request Body
  const itemsPost1RequestBody = `{}`;

  // Execute Request
  const itemsPost1Response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPost1RequestBody,
    headers: headers,
  });
  expect(itemsPost1Response.statusCode).toBe(400);
  expect(parseBody(itemsPost1Response)).toEqual({ error: "name is required" });

  // Request Body
  const itemsPost2RequestBody = `{
        "name": "   "
    }`;

  // Execute Request
  const itemsPost2Response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPost2RequestBody,
    headers: headers,
  });
  expect(itemsPost2Response.statusCode).toBe(400);
  expect(parseBody(itemsPost2Response)).toEqual({ error: "name is required" });

  const c1 = await readCountValue(client, headers);
  const items = await listItems(client, headers);

  expect(c1).toBe(c0);
  expect(c1).toBe(items.length);
});

test("count reads the same without signing in as when signed in", async () => {
  const client = new SkyrampClient();

  // No Cookie and no Authorization header.
  const anonymousResponse = await readCount(client, {});
  expect(anonymousResponse.statusCode).toBe(200);
  const anonymous = parseBody(anonymousResponse);
  expect(Number.isInteger(anonymous.count)).toBe(true);

  const cookie = await signInCookie();
  const signedInResponse = await readCount(client, { ...authHeaders(), Cookie: cookie });
  expect(signedInResponse.statusCode).toBe(200);
  const signedIn = parseBody(signedInResponse);
  expect(Number.isInteger(signedIn.count)).toBe(true);

  expect(signedIn.count).toBe(anonymous.count);
});
