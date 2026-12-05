// Started from a Skyramp integration draft: GET /api/items/count, POST /api/items, GET /api/items.
import { expect } from "@playwright/test";
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import { APP_URL } from "../support/app-session";

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const bodyOf = (res: any) => JSON.parse(res.responseBody);

async function listItems(client: SkyrampClient): Promise<any[]> {
  const itemsGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
  expect(itemsGetResponse.statusCode).toBe(200);
  return bodyOf(itemsGetResponse);
}

async function countItems(client: SkyrampClient): Promise<number> {
  const countGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
  expect(countGetResponse.statusCode).toBe(200);
  return bodyOf(countGetResponse).count;
}

test("GET /api/items lists {id, name, created_at} in ascending id order", async () => {
  const client = new SkyrampClient();
  // Make sure the list has at least one item of this test's own.
  const name = uniqueSuffix("listed-item");
  const created = await client.sendRequest({
    url: APP_URL, path: "/api/items", method: "POST", body: JSON.stringify({ name }),
    headers: { "Content-Type": "application/json" },
  });
  expect(created.statusCode).toBe(201);

  const items = await listItems(client);
  expect(Array.isArray(items)).toBe(true);
  for (const item of items) {
    expect(Object.keys(item).sort()).toStrictEqual(["created_at", "id", "name"]);
    expect(Number.isInteger(item.id)).toBe(true);
    expect(typeof item.name).toBe("string");
    expect(item.created_at).toMatch(ISO_UTC);
  }
  const ids = items.map((i) => i.id);
  for (let i = 1; i < ids.length; i++) expect(ids[i]).toBeGreaterThan(ids[i - 1]);
  expect(items).toContainEqual({ id: bodyOf(created).id, name, created_at: bodyOf(created).created_at });
});

test("POST /api/items creates the item and it appears in the list", async () => {
  const client = new SkyrampClient();
  const itemsPostRequestBody = `{
    "name": "item-1"
  }`;
  const name = uniqueSuffix("item-1");
  const itemsPostResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    headers: { "Content-Type": "application/json" },
    dataOverride: { name },
  });

  expect(itemsPostResponse.statusCode).toBe(201);
  const created = bodyOf(itemsPostResponse);
  expect(Object.keys(created).sort()).toStrictEqual(["created_at", "id", "name"]);
  expect(Number.isInteger(created.id)).toBe(true);
  expect(created.name).toBe(name);
  expect(created.created_at).toMatch(ISO_UTC);

  const items = await listItems(client);
  expect(items).toContainEqual({ id: created.id, name, created_at: created.created_at });
});

test("GET /api/items/count is a number equal to the list length and rises by 1 after a create", async () => {
  const client = new SkyrampClient();
  const countBefore = await countItems(client);
  const listBefore = await listItems(client);
  expect(typeof countBefore).toBe("number");
  expect(countBefore).toBe(listBefore.length);

  const created = await client.sendRequest({
    url: APP_URL, path: "/api/items", method: "POST", body: JSON.stringify({ name: uniqueSuffix("counted") }),
    headers: { "Content-Type": "application/json" },
  });
  expect(created.statusCode).toBe(201);

  expect(await countItems(client)).toBe(countBefore + 1);
});

test("GET /, /login, /items serve HTML and /static/styles.css serves CSS", async () => {
  const client = new SkyrampClient();
  for (const page of ["/", "/login", "/items"]) {
    const res = await client.sendRequest({ url: APP_URL, path: page, method: "GET" });
    expect(res.statusCode, page).toBe(200);
    expect(res.responseHeaders["Content-Type"], page).toContain("text/html");
  }
  const css = await client.sendRequest({ url: APP_URL, path: "/static/styles.css", method: "GET" });
  expect(css.statusCode).toBe(200);
  expect(css.responseHeaders["Content-Type"]).toContain("text/css");
});

test("a malformed JSON body is refused with 400, not a server error", async () => {
  const client = new SkyrampClient();
  const countBefore = await countItems(client);
  for (const route of ["/api/items", "/login"]) {
    const res = await client.sendRequest({
      url: APP_URL, path: route, method: "POST", body: "{bad",
      headers: { "Content-Type": "application/json" },
    });
    expect(res.statusCode, route).toBe(400);
    expect(res.responseHeaders["Content-Type"], route).toContain("application/json");
    expect(typeof bodyOf(res).error, route).toBe("string");
  }
  expect(await countItems(client)).toBe(countBefore);
});
