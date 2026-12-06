// Started from a Skyramp integration draft (Skyramp v1.3.56), then fixed and strengthened by hand.
// Checks GET /api/items/count against the items the app actually stores (GET /api/items).
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Response = { statusCode: number; responseBody: string; responseHeaders: { [name: string]: string }; cookies: { [name: string]: string } };

function contentType(response: Response): string {
  const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === "content-type");
  return key ? response.responseHeaders[key] : "";
}

async function listLength(client: SkyrampClient): Promise<number> {
  const itemsGetResponse: Response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "GET /api/items status code");
  const items = JSON.parse(itemsGetResponse.responseBody);
  assert.ok(Array.isArray(items), "GET /api/items returns an array");
  return items.length;
}

async function getCount(client: SkyrampClient, cookies?: { [name: string]: string }): Promise<number> {
  const countGetResponse: Response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    ...(cookies ? { cookies } : {}),
  });
  assert.strictEqual(countGetResponse.statusCode, 200, "GET /api/items/count status code");
  assert.match(contentType(countGetResponse), /^application\/json/, "GET /api/items/count content type");
  const body = JSON.parse(countGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ["count"], "GET /api/items/count body has only count");
  assert.ok(Number.isInteger(body.count), `count is an integer, got ${JSON.stringify(body.count)}`);
  return body.count;
}

async function createItem(client: SkyrampClient, prefix: string): Promise<string> {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "${prefix}"
  }`;
  const name = uniqueSuffix(prefix);
  const itemsPostResponse: Response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "POST /api/items status code");
  assert.strictEqual(JSON.parse(itemsPostResponse.responseBody).name, name, "created item name");
  return name;
}

test.describe("GET /api/items/count", () => {
  test("count equals the number of items listed, before and after creating one", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const before = await listLength(client);
    assert.strictEqual(await getCount(client), before, "count equals GET /api/items length");

    await createItem(client, "count-check");
    const after = await listLength(client);
    assert.strictEqual(await getCount(client), after, "count equals GET /api/items length after a create");
  });

  test("creating an item raises the count by exactly one", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);
    await createItem(client, "count-inc");
    const c1 = await getCount(client);
    assert.strictEqual(c1, c0 + 1, "count rises by one after a create");
    assert.strictEqual(c1, await listLength(client), "count equals GET /api/items length after a create");
  });

  test("refused item creations leave the count unchanged", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);

    // Request Body
    const itemsPost1RequestBody = `{
      "name": "   "
    }`;
    const itemsPost1Response: Response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: itemsPost1RequestBody,
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, "blank name status code");
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: "name is required" });

    // Request Body
    const itemsPost2RequestBody = `{}`;
    const itemsPost2Response: Response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: itemsPost2RequestBody,
    });
    assert.strictEqual(itemsPost2Response.statusCode, 400, "missing name status code");
    assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: "name is required" });

    const c1 = await getCount(client);
    assert.strictEqual(c1, c0, "count unchanged after refused creates");
    assert.strictEqual(c1, await listLength(client), "count equals GET /api/items length");
  });

  test("count is readable without signing in and matches the signed-in count", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const anonymous = await getCount(client);

    const loginResponse: Response = await client.sendRequest({
      url: URL_localhost,
      path: "/login",
      method: "POST",
      formParams: { email: process.env.SKYRAMP_UI_USERNAME, password: process.env.SKYRAMP_UI_PASSWORD },
    });
    assert.strictEqual(loginResponse.statusCode, 303, "login status code");
    const session = (loginResponse.cookies || {}).session;
    assert.ok(session, "login sets the session cookie");

    const signedIn = await getCount(client, { session });
    assert.strictEqual(signedIn, anonymous, "same count with and without a session");
  });

  test("count matches the list length, not one more", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    await createItem(client, "count-f1");
    const length = await listLength(client);
    assert.ok(length >= 1, "at least the item just created is listed");
    assert.strictEqual(await getCount(client), length, "count equals GET /api/items length");
  });
});
