// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright
// --language javascript), then fixed and strengthened to the cases of GET /api/items/count.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import { expect } from "@playwright/test";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

async function getJson(client: SkyrampClient, path: string, headers?: { [name: string]: string }) {
  const response = await client.sendRequest({ url: URL_localhost, path, method: "GET", headers });
  return {
    statusCode: response.statusCode,
    headers: lowerKeys(response.responseHeaders),
    raw: response.responseBody as string,
    body: JSON.parse(response.responseBody as string),
  };
}

async function postItem(client: SkyrampClient, body: string, dataOverride?: { [field: string]: string }) {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    dataOverride,
  });
  return { statusCode: response.statusCode, body: JSON.parse(response.responseBody as string) };
}

function lowerKeys(headers: { [name: string]: unknown } | undefined) {
  const out: { [name: string]: string } = {};
  for (const [k, v] of Object.entries(headers ?? {})) out[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v);
  return out;
}

async function readCount(client: SkyrampClient): Promise<number> {
  const res = await getJson(client, "/api/items/count");
  expect(res.statusCode).toBe(200);
  return res.body.count;
}

test.describe("GET /api/items/count", () => {
  test("returns 200 with only an integer count equal to the number of listed items, without signing in", async () => {
    test.setTimeout(60000);
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    // Make sure there is at least one item so the comparison is not 0 === 0.
    const created = await postItem(client, `{"name": "count-list-probe"}`, { name: uniqueSuffix("count-list-probe") });
    expect(created.statusCode).toBe(201);

    const list = await getJson(client, "/api/items");
    expect(list.statusCode).toBe(200);
    const countGetResponse = await getJson(client, "/api/items/count");

    expect(countGetResponse.statusCode).toBe(200);
    expect(countGetResponse.headers["content-type"]).toContain("application/json");
    expect(Object.keys(countGetResponse.body)).toEqual(["count"]);
    expect(typeof countGetResponse.body.count).toBe("number");
    expect(Number.isInteger(countGetResponse.body.count)).toBe(true);
    // The raw JSON carries a number, not a quoted string.
    expect(countGetResponse.raw).toMatch(/^\{"count":\d+\}$/);
    expect(countGetResponse.body.count).toBe((list.body as Item[]).length);
  });

  test("goes up by exactly one per created item and still matches the list", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const c0 = await readCount(client);

    const first = await postItem(client, `{"name": "count-probe"}`, { name: uniqueSuffix("count-probe") });
    expect(first.statusCode).toBe(201);
    expect(await readCount(client)).toBe(c0 + 1);

    const second = await postItem(client, `{"name": "count-probe-b"}`, { name: uniqueSuffix("count-probe-b") });
    expect(second.statusCode).toBe(201);
    const third = await postItem(client, `{"name": "count-probe-c"}`, { name: uniqueSuffix("count-probe-c") });
    expect(third.statusCode).toBe(201);
    const c3 = await readCount(client);
    expect(c3).toBe(c0 + 3);

    const list = await getJson(client, "/api/items");
    const ids = (list.body as Item[]).map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining([first.body.id, second.body.id, third.body.id]));
    expect(ids.length).toBe(c3);
  });

  test("is unchanged by a create refused for a missing or blank name", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const c0 = await readCount(client);

    const missing = await postItem(client, `{}`);
    expect(missing.statusCode).toBe(400);
    expect(missing.body).toEqual({ error: "name is required" });

    const blank = await postItem(client, `{"name": "   "}`);
    expect(blank.statusCode).toBe(400);
    expect(blank.body).toEqual({ error: "name is required" });

    expect(await readCount(client)).toBe(c0);
  });

  test("gives the same answer with the signed-in user's session cookie as without one", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const cookie = { Cookie: `session=${process.env.SKYRAMP_TEST_TOKEN}` };

    // The cookie is a real session: /api/me accepts it.
    const me = await getJson(client, "/api/me", cookie);
    expect(me.statusCode).toBe(200);

    const anonymous = await getJson(client, "/api/items/count");
    const signedIn = await getJson(client, "/api/items/count", cookie);
    expect(anonymous.statusCode).toBe(200);
    expect(signedIn.statusCode).toBe(200);
    expect(Number.isInteger(anonymous.body.count)).toBe(true);
    expect(signedIn.body).toEqual({ count: anonymous.body.count });
  });

  test("ignores query parameters", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const plain = await getJson(client, "/api/items/count");
    const filtered = await getJson(client, "/api/items/count?name=zzz-none&limit=1");
    expect(plain.statusCode).toBe(200);
    expect(filtered.statusCode).toBe(200);
    expect(filtered.body).toEqual({ count: plain.body.count });
  });
});

test.describe("/api/items alongside the count route", () => {
  test("GET lists items and POST still creates and refuses a missing name", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await getJson(client, "/api/items");
    expect(before.statusCode).toBe(200);
    expect(Array.isArray(before.body)).toBe(true);

    const name = uniqueSuffix("items-list-probe");
    const created = await postItem(client, `{"name": "items-list-probe"}`, { name });
    expect(created.statusCode).toBe(201);
    expect(created.body).toEqual({ id: expect.any(Number), name, created_at: expect.any(String) });

    const after = await getJson(client, "/api/items");
    expect(after.statusCode).toBe(200);
    const listed = (after.body as Item[]).find((i) => i.id === created.body.id);
    expect(listed).toEqual(created.body);
    for (const item of after.body as Item[]) expect(Object.keys(item).sort()).toEqual(["created_at", "id", "name"]);

    const refused = await postItem(client, `{}`);
    expect(refused.statusCode).toBe(400);
    expect(refused.body).toEqual({ error: "name is required" });
  });
});
