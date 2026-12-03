// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright --language javascript).
// GET /api/items/count: the number of stored items as {"count": <integer>}, readable without signing in.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import { expect } from "@playwright/test";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count is a table-wide total: run these one at a time so the deltas each test reads are its own.
test.describe.configure({ mode: "serial" });

type Response = Awaited<ReturnType<SkyrampClient["sendRequest"]>> & {
  statusCode: number;
  responseBody: string;
  responseHeaders?: { [name: string]: string | string[] };
};

async function send(client: SkyrampClient, options: Parameters<SkyrampClient["sendRequest"]>[0]): Promise<Response> {
  return (await client.sendRequest({ url: URL_localhost, ...options })) as Response;
}

function contentType(response: Response): string {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((name) => name.toLowerCase() === "content-type");
  const value = key ? headers[key] : "";
  return Array.isArray(value) ? value.join(";") : String(value);
}

/** GET /api/items/count, asserting 200 and a JSON {"count": <integer>} body; returns the count. */
async function readCount(client: SkyrampClient, cookies?: { [name: string]: string }): Promise<number> {
  const response = await send(client, { path: "/api/items/count", method: "GET", cookies });
  expect(response.statusCode, "GET /api/items/count status").toBe(200);
  expect(contentType(response)).toContain("application/json");
  const body = JSON.parse(response.responseBody);
  expect(body).toHaveProperty("count");
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
  const response = await send(client, { path: "/api/items", method: "GET" });
  expect(response.statusCode, "GET /api/items status").toBe(200);
  const items = JSON.parse(response.responseBody);
  expect(Array.isArray(items)).toBe(true);
  return items;
}

test("count is an integer equal to the length of the items list", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const before = await listItems(client);
  const count = await readCount(client);
  const after = await listItems(client);

  // No writes between the reads: the count matches the list read on both sides of it.
  expect(after.length).toBe(before.length);
  expect(count).toBe(before.length);
});

test("count goes up by one for each item created and still equals the list length", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const c0 = await readCount(client);

  // Request Body
  const itemsPostRequestBody = `{
    "name": "count-probe-a"
  }`;
  const nameA = uniqueSuffix("count-probe-a");
  const itemsPostResponse = await send(client, {
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name: nameA },
  });
  expect(itemsPostResponse.statusCode, "first POST /api/items status").toBe(201);
  expect(JSON.parse(itemsPostResponse.responseBody).name).toBe(nameA);

  expect(await readCount(client)).toBe(c0 + 1);

  // Request Body
  const itemsPost1RequestBody = `{
    "name": "count-probe-b"
  }`;
  const nameB = uniqueSuffix("count-probe-b");
  const itemsPost1Response = await send(client, {
    path: "/api/items",
    method: "POST",
    body: itemsPost1RequestBody,
    dataOverride: { name: nameB },
  });
  expect(itemsPost1Response.statusCode, "second POST /api/items status").toBe(201);
  expect(JSON.parse(itemsPost1Response.responseBody).name).toBe(nameB);

  const c2 = await readCount(client);
  expect(c2).toBe(c0 + 2);

  const items = await listItems(client);
  expect(items.length).toBe(c2);
  const names = items.map((item) => item.name);
  expect(names).toContain(nameA);
  expect(names).toContain(nameB);
});

test("a refused item create leaves the count unchanged", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const c0 = await readCount(client);

  for (const body of ["{}", '{"name":""}', '{"name":"   "}', '{"name":123}']) {
    const response = await send(client, {
      path: "/api/items",
      method: "POST",
      body,
      headers: { "Content-Type": "application/json" },
    });
    expect(response.statusCode, `POST /api/items ${body} status`).toBe(400);
    expect(JSON.parse(response.responseBody), `POST /api/items ${body} body`).toEqual({ error: "name is required" });
  }

  expect(await readCount(client)).toBe(c0);
});

test("count is readable without signing in, like the items list", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  // No session cookie at all.
  await readCount(client);
  // A tampered session cookie that fails signature verification.
  await readCount(client, { session: "s%3Abogus.bad" });

  const listResponse = await send(client, { path: "/api/items", method: "GET" });
  expect(listResponse.statusCode).toBe(200);
});
