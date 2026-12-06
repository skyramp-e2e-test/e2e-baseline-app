// Started from a Skyramp v1.3.56 contract test draft for GET /api/items/count, then extended to the
// cases GET /api/items/count must meet: its shape, agreement with GET /api/items, and how it follows
// accepted and refused POST /api/items, for anonymous and signed-in callers.

// Import of required libraries
import { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The cases read the shared items table before and after their own writes: keep them in order.
test.describe.configure({ mode: "serial" });

function authHeaders(): { [name: string]: string } {
  const headers: { [name: string]: string } = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

async function getCountResponse(client: SkyrampClient, cookies?: { [name: string]: string }) {
  return client.sendRequest({
    url: URL,
    path: "/api/items/count",
    method: "GET",
    headers: authHeaders(),
    ...(cookies ? { cookies } : {}),
  });
}

async function getCount(client: SkyrampClient): Promise<number> {
  const response = await getCountResponse(client);
  assert.strictEqual(response.statusCode, 200, "GET /api/items/count status code");
  return JSON.parse(response.responseBody).total;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
  const items = JSON.parse(response.responseBody);
  assert.ok(Array.isArray(items), "GET /api/items answers a JSON array");
  return items;
}

async function postItem(client: SkyrampClient, body: unknown) {
  return client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// contract test for /api/items/count GET
test("count answers 200 with a JSON object holding only a non-negative integer total", async () => {
  // Invocation of Skyramp Client
  const client = new SkyrampClient();

  // Expected Response Body
  const expectedCountGetResponseBody = `{
        "total": 3
    }`;

  // Execute Request
  const countGetResponse = await getCountResponse(client);

  // Generated Assertions
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  assert.ok(checkSchema(countGetResponse, expectedCountGetResponseBody), "schema should match");
  assert.notStrictEqual(getResponseValue(countGetResponse, "total"), null, "value should not be null");

  const contentType = Object.entries(countGetResponse.responseHeaders).find(
    ([name]) => name.toLowerCase() === "content-type"
  )?.[1];
  assert.ok(String(contentType).startsWith("application/json"), `content-type is JSON, got ${contentType}`);

  const body = JSON.parse(countGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ["total"], "body has exactly one key, total");
  assert.strictEqual(Object.prototype.hasOwnProperty.call(body, "count"), false, "the old count field is gone");
  assert.strictEqual(typeof body.total, "number", "total is a JSON number, not a string");
  assert.ok(Number.isInteger(body.total), `total is an integer, got ${body.total}`);
  assert.ok(body.total >= 0, `total is non-negative, got ${body.total}`);
});

test("count equals the length of the GET /api/items list", async () => {
  const client = new SkyrampClient();
  const items = await listItems(client);
  const count = await getCount(client);
  assert.strictEqual(count, items.length, "count equals GET /api/items length");
});

test("count rises by exactly the number of items created and matches the list", async () => {
  const client = new SkyrampClient();
  const before = await getCount(client);

  const names = [1, 2, 3].map((i) => uniqueSuffix(`count-test-${i}`));
  for (const name of names) {
    const created = await postItem(client, { name });
    assert.strictEqual(created.statusCode, 201, `POST /api/items ${name} status code`);
    assert.strictEqual(JSON.parse(created.responseBody).name, name, "created item has the name sent");
  }

  const after = await getCount(client);
  assert.strictEqual(after, before + 3, "count rose by exactly 3");

  const items = await listItems(client);
  assert.strictEqual(items.length, after, "GET /api/items length equals count");
  for (const name of names) {
    assert.strictEqual(items.filter((item) => item.name === name).length, 1, `list holds ${name} once`);
  }

  assert.strictEqual(await getCount(client), after, "reading the count does not change it");
});

test("refused POST /api/items requests do not change the count", async () => {
  const client = new SkyrampClient();
  const before = await getCount(client);

  const refusedBodies = [{}, { name: "" }, { name: "   " }, { name: 5 }, { name: null }];
  for (const body of refusedBodies) {
    const response = await postItem(client, body);
    assert.strictEqual(response.statusCode, 400, `POST /api/items ${JSON.stringify(body)} status code`);
  }

  assert.strictEqual(await getCount(client), before, "count unchanged after refused POSTs");
});

test("count answers the same for an anonymous and a signed-in caller", async () => {
  const client = new SkyrampClient();
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(email && password, "SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD hold the test user's sign-in");

  const login = await client.sendRequest({
    url: URL,
    path: "/login",
    method: "POST",
    formParams: { email, password },
  });
  assert.strictEqual(login.statusCode, 303, "POST /login status code");
  assert.strictEqual(
    Object.entries(login.responseHeaders).find(([name]) => name.toLowerCase() === "location")?.[1],
    "/items",
    "sign-in succeeded (redirects to /items)"
  );
  const session = login.cookies["session"];
  assert.ok(session, "POST /login set the session cookie");

  const anonymous = await getCountResponse(client);
  const signedIn = await getCountResponse(client, { session });
  assert.strictEqual(anonymous.statusCode, 200, "anonymous status code");
  assert.strictEqual(signedIn.statusCode, 200, "signed-in status code");
  const anonymousCount = JSON.parse(anonymous.responseBody).total;
  const signedInCount = JSON.parse(signedIn.responseBody).total;
  assert.strictEqual(typeof anonymousCount, "number", "anonymous count is a number");
  assert.strictEqual(signedInCount, anonymousCount, "signed-in count equals anonymous count");
});
