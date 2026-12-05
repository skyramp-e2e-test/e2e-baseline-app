// Contract tests for the e2e-repo-3 labels service, which reads this app's GET /api/items,
// from the Skyramp draft for GET /api/summary.
import { test, checkSchema, getBaseUrl } from "@skyramp/skyramp";
import assert from "assert";
import { client, body, getCount, listItems, uniqueName } from "../support/app-api";

const LABELS_URL: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

const JSON_HEADERS = { "Content-Type": "application/json" };

async function listLabels(): Promise<Array<{ id: number; name: string }>> {
  const r = await client.sendRequest({ url: LABELS_URL, path: "/api/labels", method: "GET" });
  assert.strictEqual(r.statusCode, 200);
  return body(r);
}


test("labels GET /health answers 200 {status: ok}", async () => {
  const r = await client.sendRequest({ url: LABELS_URL, path: "/health", method: "GET" });
  assert.strictEqual(r.statusCode, 200);
  assert.deepStrictEqual(body(r), { status: "ok" });
});

test("POST /api/labels creates a label that GET /api/labels lists", async () => {
  const name = uniqueName("l");
  const r = await client.sendRequest({
    url: LABELS_URL,
    path: "/api/labels",
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ name }),
  });
  assert.strictEqual(r.statusCode, 201);
  const label = body(r);
  assert.ok(Number.isInteger(label.id));
  assert.deepStrictEqual(label, { id: label.id, name });
  assert.deepStrictEqual((await listLabels()).find((l) => l.id === label.id), { id: label.id, name });
});

test("GET /api/summary counts labels and this app's items, agreeing with GET /api/items/count", async () => {
  const labels = await listLabels();
  const { items } = await listItems();
  const { count } = await getCount();

  const r = await client.sendRequest({ url: LABELS_URL, path: "/api/summary", method: "GET" });
  assert.strictEqual(r.statusCode, 200, "status code");
  assert.ok(checkSchema(r, `{"labels": 0, "items": 19}`), "schema should match");
  const summary = body(r);
  assert.deepStrictEqual(summary, { labels: labels.length, items: items.length });
  assert.strictEqual(summary.items, count, "summary items equals GET /api/items/count");
});

test("labels answers 404 {error: Not found} for an unknown route", async () => {
  const r = await client.sendRequest({ url: LABELS_URL, path: "/nope", method: "GET" });
  assert.strictEqual(r.statusCode, 404);
  assert.deepStrictEqual(body(r), { error: "Not found" });
});
