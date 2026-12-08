// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright --language javascript).
// GET /api/items/count and the /api/items routes around it.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require("@skyramp/skyramp");
const assert = require("assert");

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// Tests in this file read and change the shared item count, so they run one after another.
test.describe.configure({ mode: "serial" });

function authHeaders() {
  // Definition of authentication header
  const headers = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

function jsonHeaders() {
  return { ...authHeaders(), "Content-Type": "application/json" };
}

function headerValue(response, name) {
  const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === name);
  if (key === undefined) return undefined;
  const value = response.responseHeaders[key];
  return Array.isArray(value) ? value.join(", ") : String(value);
}

async function getCount(client, extra = {}) {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers: authHeaders(),
    ...extra,
  });
  assert.strictEqual(response.statusCode, 200, "status code");
  return { response, body: JSON.parse(response.responseBody) };
}

async function listItems(client) {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  assert.strictEqual(response.statusCode, 200, "status code");
  return { response, body: JSON.parse(response.responseBody) };
}

async function createItem(client, base) {
  const name = uniqueSuffix(base);
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name: base }),
    headers: jsonHeaders(),
    dataOverride: { name },
  });
  assert.strictEqual(response.statusCode, 201, "status code");
  const body = JSON.parse(response.responseBody);
  assert.strictEqual(body.name, name);
  return body;
}

test("count answers 200 JSON with only a count equal to the item list length", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();
  // Make sure at least one item exists so the comparison is not 0 === 0.
  await createItem(client, "count-list");

  const { body: items } = await listItems(client);
  const { response, body } = await getCount(client);

  assert.match(headerValue(response, "content-type") || "", /^application\/json/);
  assert.deepStrictEqual(Object.keys(body), ["count"]);
  assert.strictEqual(body.count, items.length);
});

test("count is a non-negative JSON integer, not a string", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();
  const { response, body } = await getCount(client);

  assert.match(response.responseBody, /^\{"count":\d+\}$/);
  assert.strictEqual(typeof body.count, "number");
  assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
  assert.ok(body.count >= 0, `count ${body.count} is not negative`);
});

test("count goes up by exactly the number of items created", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();
  const { body: before } = await getCount(client);

  const first = await createItem(client, "count-probe");
  const { body: afterOne } = await getCount(client);
  assert.strictEqual(afterOne.count, before.count + 1);

  const second = await createItem(client, "count-probe");
  const third = await createItem(client, "count-probe");
  const { body: afterThree } = await getCount(client);
  assert.strictEqual(afterThree.count, before.count + 3);

  const { body: items } = await listItems(client);
  assert.strictEqual(items.length, afterThree.count);
  const names = items.map((i) => i.name);
  for (const made of [first, second, third]) {
    assert.ok(names.includes(made.name), `${made.name} is listed`);
  }
});

test("refused item creates leave the count unchanged", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();
  const { body: before } = await getCount(client);

  for (const invalid of [{ name: "" }, { name: "   " }, {}, { name: 123 }]) {
    const response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: JSON.stringify(invalid),
      headers: jsonHeaders(),
    });
    assert.strictEqual(response.statusCode, 400, `status code for ${JSON.stringify(invalid)}`);
    assert.deepStrictEqual(JSON.parse(response.responseBody), { error: "name is required" });
  }

  const { body: after } = await getCount(client);
  assert.strictEqual(after.count, before.count);
});

test("count is readable signed out and gives the same answer signed in", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const anonymous = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
  });
  assert.strictEqual(anonymous.statusCode, 200, "status code");
  const anonymousBody = JSON.parse(anonymous.responseBody);
  assert.strictEqual(typeof anonymousBody.count, "number");

  const login = await client.sendRequest({
    url: URL_localhost,
    path: "/login",
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    formParams: {
      email: process.env.SKYRAMP_UI_USERNAME,
      password: process.env.SKYRAMP_UI_PASSWORD,
    },
  });
  assert.strictEqual(login.statusCode, 303, "login status code");
  assert.strictEqual(headerValue(login, "location"), "/items");
  const setCookie = headerValue(login, "set-cookie") || "";
  const session = /session=([^;]+)/.exec(setCookie);
  assert.ok(session, `login set a session cookie: ${setCookie}`);

  const signedIn = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers: { Cookie: `session=${session[1]}` },
  });
  assert.strictEqual(signedIn.statusCode, 200, "status code");
  assert.deepStrictEqual(JSON.parse(signedIn.responseBody), { count: anonymousBody.count });
});

test("query string parameters do not change the count", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();
  const { body: plain } = await getCount(client);
  const { body: withQuery } = await getCount(client, {
    queryParams: {
      limit: ["1"],
      name: ["x"],
    },
  });
  assert.deepStrictEqual(withQuery, { count: plain.count });
});

test("item list is still an id-ordered array of id, name and created_at", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();
  const made = await createItem(client, "count-list-shape");
  const { body: items } = await listItems(client);

  assert.ok(Array.isArray(items), "body is an array");
  for (const item of items) {
    assert.deepStrictEqual(Object.keys(item).sort(), ["created_at", "id", "name"]);
  }
  const ids = items.map((i) => i.id);
  assert.deepStrictEqual(ids, [...ids].sort((a, b) => a - b));
  const listed = items.find((i) => i.id === made.id);
  assert.deepStrictEqual(listed, made);
});
