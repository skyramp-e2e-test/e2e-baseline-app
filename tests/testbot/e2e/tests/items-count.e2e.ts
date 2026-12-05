// Started from a Skyramp integration draft (GET /api/items, GET /api/items/count, POST /api/items).
// GET /api/items/count must answer 200 {"count": N}, N being the number of stored items as a JSON integer.
// The app has no route to delete items: the items these tests create are named "count-probe-..." and stay.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The tests in this file create items and read the global count: run them one after another.
test.describe.configure({ mode: "serial" });

function contentType(response: { responseHeaders: Record<string, unknown> }): string {
  const entry = Object.entries(response.responseHeaders || {}).find(([k]) => k.toLowerCase() === "content-type");
  const value = entry ? entry[1] : "";
  return String(Array.isArray(value) ? value[0] : value);
}

async function readList(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "GET /api/items status code");
  const items = JSON.parse(itemsGetResponse.responseBody);
  assert.ok(Array.isArray(items), "GET /api/items returns an array");
  return items;
}

async function readCount(client: SkyrampClient, headers?: Record<string, string>): Promise<number> {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    ...(headers ? { headers } : {}),
  });
  assert.strictEqual(countGetResponse.statusCode, 200, "GET /api/items/count status code");
  assert.match(contentType(countGetResponse), /^application\/json/, "GET /api/items/count content type");
  const body = JSON.parse(countGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ["count"], "body has exactly the count field");
  assert.strictEqual(typeof body.count, "number", "count is a JSON number, not a string");
  assert.ok(Number.isInteger(body.count), "count is an integer");
  return body.count;
}

async function createItem(client: SkyrampClient): Promise<{ id: number; name: string }> {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "count-probe"
  }`;
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name: uniqueSuffix("count-probe") },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "POST /api/items status code");
  const created = JSON.parse(itemsPostResponse.responseBody);
  assert.match(created.name, /^count-probe/, "created item carries the name sent");
  return created;
}

async function sessionCookie(): Promise<string> {
  // Signs in as the user the app seeds at startup; the credentials come from the environment.
  const response = await fetch(`${URL_localhost}/login`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      email: process.env.SKYRAMP_UI_USERNAME as string,
      password: process.env.SKYRAMP_UI_PASSWORD as string,
    }).toString(),
    redirect: "manual",
  });
  assert.strictEqual(response.status, 303, "POST /login status code");
  assert.strictEqual(response.headers.get("location"), "/items", "sign-in succeeded");
  const cookie = response.headers.getSetCookie().find((c) => c.startsWith("session="));
  assert.ok(cookie, "sign-in returned a session cookie");
  return cookie.split(";")[0];
}

test.describe("GET /api/items/count", () => {
  test("returns the number of listed items as a JSON integer", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await readList(client);
    const count = await readCount(client);
    const after = await readList(client);

    assert.strictEqual(before.length, after.length, "the list did not change while the count was read");
    assert.strictEqual(count, before.length, "count equals the number of items GET /api/items lists");

    // Unknown query parameters do not change the answer.
    const withQuery = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items/count",
      method: "GET",
      queryParams: { foo: "bar" },
    });
    assert.strictEqual(withQuery.statusCode, 200, "status code with an extra query parameter");
    assert.deepStrictEqual(JSON.parse(withQuery.responseBody), { count: before.length });
  });

  test("goes up by one for each item created", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);

    const first = await createItem(client);
    const c1 = await readCount(client);
    assert.strictEqual(c1, c0 + 1, "count after one create");
    const listAfterFirst = await readList(client);
    assert.strictEqual(c1, listAfterFirst.length, "count equals the new list length");
    assert.ok(listAfterFirst.some((i) => i.id === first.id && i.name === first.name), "created item is listed");

    await createItem(client);
    const c2 = await readCount(client);
    assert.strictEqual(c2, c0 + 2, "count after two creates");
  });

  test("does not change when a create is refused", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);

    const refusedBodies = [`{"name": "   "}`, `{}`, `{"name": ""}`, `{"name": null}`, `{"name": 123}`];
    for (const body of refusedBodies) {
      const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body,
      });
      assert.strictEqual(itemsPost1Response.statusCode, 400, `POST /api/items ${body} status code`);
      assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: "name is required" });
    }

    const c1 = await readCount(client);
    assert.strictEqual(c1, c0, "count after refused creates");
  });

  test("is readable without signing in and gives the same count signed in", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const cookie = await sessionCookie();

    const anonymous = await readCount(client);
    const signedIn = await readCount(client, { Cookie: cookie });
    assert.strictEqual(signedIn, anonymous, "signed-in and anonymous counts agree");
    const listed = await readList(client);
    assert.strictEqual(anonymous, listed.length, "anonymous count equals the list length");
  });
});
