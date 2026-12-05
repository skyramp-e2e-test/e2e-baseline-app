// Started from a Skyramp contract draft for POST /api/items.
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import * as assert from "assert";
import { randomUUID } from "crypto";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
// The app has no route to delete items: every name made here starts with this prefix so it can be found.
const PREFIX = "testbot-items-";

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

const uniqueName = () => `${PREFIX}${randomUUID()}`;

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const response = await client.sendRequest({ url: URL, path: "/api/items", method: "GET", headers: authHeaders() });
  assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
  return JSON.parse(response.responseBody);
}

async function postItem(client: SkyrampClient, body: string) {
  return client.sendRequest({ url: URL, path: "/api/items", method: "POST", body, headers: authHeaders({ "Content-Type": "application/json" }) });
}

test("item list is an array ordered by id with id, name and created_at", async () => {
  const client = new SkyrampClient();
  // Make sure the list has at least two items to compare.
  for (let i = 0; i < 2; i++) assert.strictEqual((await postItem(client, JSON.stringify({ name: uniqueName() }))).statusCode, 201);
  const items = await listItems(client);
  assert.ok(Array.isArray(items));
  assert.ok(items.length >= 2);
  for (const item of items) {
    assert.ok(Number.isInteger(item.id), `id ${item.id}`);
    assert.strictEqual(typeof item.name, "string");
    assert.ok(!Number.isNaN(Date.parse(item.created_at)), `created_at ${item.created_at}`);
  }
  for (let i = 1; i < items.length; i++) assert.ok(items[i].id > items[i - 1].id, `ids not ascending at ${i}`);
});

test("item count equals the list length and goes up by one after a create", async () => {
  const client = new SkyrampClient();
  const countResponse = await client.sendRequest({ url: URL, path: "/api/items/count", method: "GET", headers: authHeaders() });
  assert.strictEqual(countResponse.statusCode, 200);
  const countBody = JSON.parse(countResponse.responseBody);
  assert.deepStrictEqual(Object.keys(countBody), ["count"]);
  assert.ok(Number.isInteger(countBody.count));
  const items = await listItems(client);
  assert.strictEqual(countBody.count, items.length);
  const name = uniqueName();
  assert.strictEqual((await postItem(client, JSON.stringify({ name }))).statusCode, 201);
  const after = JSON.parse((await client.sendRequest({ url: URL, path: "/api/items/count", method: "GET", headers: authHeaders() })).responseBody).count;
  assert.strictEqual(after, countBody.count + 1);
  assert.strictEqual(after, (await listItems(client)).length);
});

test("malformed JSON body on POST /api/items is a 400, not a server error", async ({ request }) => {
  const response = await request.post(`${URL}/api/items`, { headers: authHeaders({ "Content-Type": "application/json" }), data: '{"name": ' });
  assert.strictEqual(response.status(), 400, `status ${response.status()} body ${await response.text()}`);
});

test("a 90 kB name is accepted in full", async () => {
  const client = new SkyrampClient();
  const name = PREFIX + "y".repeat(90000 - PREFIX.length);
  const response = await postItem(client, JSON.stringify({ name }));
  assert.strictEqual(response.statusCode, 201);
  const created = JSON.parse(response.responseBody);
  assert.strictEqual(created.name.length, 90000);
  assert.strictEqual(created.name, name);
});

test("a body over the JSON limit on POST /api/items is a 413, not a server error", async ({ request }) => {
  const marker = uniqueName();
  const name = marker + "y".repeat(110000);
  const response = await request.post(`${URL}/api/items`, { headers: authHeaders({ "Content-Type": "application/json" }), data: JSON.stringify({ name }) });
  const stored = ((await (await request.get(`${URL}/api/items`)).json()) as Array<{ name: string }>).some((item) => item.name.startsWith(marker));
  assert.strictEqual(stored, false, "oversized item was stored");
  assert.strictEqual(response.status(), 413, `status ${response.status()} body ${await response.text()}`);
});

test("a name with a NUL character is not a server error and is not stored wrongly", async ({ request }) => {
  const marker = uniqueName();
  const sent = [
    { label: "json", send: () => request.post(`${URL}/api/items`, { headers: authHeaders({ "Content-Type": "application/json" }), data: JSON.stringify({ name: `${marker}-a\u0000b` }) }) },
    { label: "form", send: () => request.post(`${URL}/api/items`, { headers: authHeaders({ "Content-Type": "application/x-www-form-urlencoded" }), data: `name=${marker}-c%00d` }) },
  ];
  for (const { label, send } of sent) {
    const response = await send();
    const items = (await (await request.get(`${URL}/api/items`)).json()) as Array<{ id: number; name: string }>;
    const mine = items.filter((item) => item.name.startsWith(marker));
    assert.notStrictEqual(response.status(), 500, `${label}: status 500 body ${await response.text()}`);
    if (response.status() === 201) {
      const created = await response.json();
      const stored = items.find((item) => item.id === created.id);
      assert.ok(stored, `${label}: created item not listed`);
      assert.strictEqual(stored!.name, created.name, `${label}: stored name differs`);
    } else {
      assert.strictEqual(response.status(), 400, `${label}: status`);
      assert.match((await response.json()).error, /name/);
      assert.strictEqual(mine.filter((item) => item.name.includes(label === "json" ? "-a" : "-c")).length, 0, `${label}: refused item stored`);
    }
  }
});
