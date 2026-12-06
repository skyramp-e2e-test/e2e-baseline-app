// The labels service: its labels and its summary of e2e-baseline-app's items.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

const URL_labels: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");
const URL_app: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

function json(response: { responseBody?: string }): any {
  return JSON.parse(response.responseBody || "null");
}

async function listLabels(client: SkyrampClient): Promise<any[]> {
  const labelsGetResponse = await client.sendRequest({ url: URL_labels, path: "/api/labels", method: "GET" });
  assert.strictEqual(labelsGetResponse.statusCode, 200, "labels status code");
  const labels = json(labelsGetResponse);
  assert.ok(Array.isArray(labels), "labels is a JSON array");
  return labels;
}

async function listAppItems(client: SkyrampClient): Promise<any[]> {
  const itemsGetResponse = await client.sendRequest({ url: URL_app, path: "/api/items", method: "GET" });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "app items status code");
  return json(itemsGetResponse);
}

async function readSummary(client: SkyrampClient): Promise<any> {
  const summaryGetResponse = await client.sendRequest({ url: URL_labels, path: "/api/summary", method: "GET" });
  assert.strictEqual(summaryGetResponse.statusCode, 200, "summary status code");
  return json(summaryGetResponse);
}

test("labels are listed and the service is healthy", async () => {
  const client = new SkyrampClient();
  await listLabels(client);
  const health = await client.sendRequest({ url: URL_labels, path: "/health", method: "GET" });
  assert.strictEqual(health.statusCode, 200, "health status code");
  assert.deepStrictEqual(json(health), { status: "ok" }, "health body");
});

test("creating labels trims the name, gives a new id and lists them", async () => {
  const client = new SkyrampClient();
  const created: any[] = [];
  for (const prefix of ["lab", "lab-second"]) {
    const name = uniqueSuffix(prefix);
    const labelsPostRequestBody = JSON.stringify({ name: `  ${name}  ` });
    const labelsPostResponse = await client.sendRequest({
      url: URL_labels,
      path: "/api/labels",
      method: "POST",
      body: labelsPostRequestBody,
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(labelsPostResponse.statusCode, 201, "status code");
    const label = json(labelsPostResponse);
    assert.ok(Number.isInteger(label.id), "id is an integer");
    assert.deepStrictEqual(label, { id: label.id, name }, "label has the trimmed name");
    created.push(label);
  }
  assert.ok(created[1].id > created[0].id, "the second label gets a larger id");
  const labels = await listLabels(client);
  for (const label of created) {
    assert.deepStrictEqual(labels.filter((l) => l.id === label.id), [label], `label ${label.name} is listed`);
  }
});

test("a missing, blank or non-string label name is refused and nothing is stored", async () => {
  const client = new SkyrampClient();
  const before = await listLabels(client);
  for (const body of ["{}", '{"name": ""}', '{"name": "  "}', '{"name": 5}']) {
    const response = await client.sendRequest({
      url: URL_labels, path: "/api/labels", method: "POST", body, headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(response.statusCode, 400, `${body} status code`);
    assert.deepStrictEqual(json(response), { error: "name is required" }, `${body} error`);
  }
  const after = await listLabels(client);
  const maxIdBefore = before.reduce((max, l) => Math.max(max, l.id), 0);
  const stored = after.filter((l) => l.id > maxIdBefore && ["", "5"].includes(String(l.name).trim()));
  assert.deepStrictEqual(stored, [], "no label was stored from a refused request");
});

test("the summary reports the label count and the app's item count", async () => {
  const client = new SkyrampClient();
  // Other tests may add items or labels meanwhile: read until both lists are unchanged around the summary.
  let checked = false;
  for (let attempt = 0; attempt < 10 && !checked; attempt++) {
    const labels = await listLabels(client);
    const items = await listAppItems(client);
    const summary = await readSummary(client);
    const labelsAgain = await listLabels(client);
    const itemsAgain = await listAppItems(client);
    if (labels.length !== labelsAgain.length || items.length !== itemsAgain.length) continue;
    assert.deepStrictEqual(summary, { labels: labels.length, items: items.length }, "summary counts");
    checked = true;
  }
  assert.ok(checked, "the lists stayed unchanged long enough to compare");

  const before = await readSummary(client);
  const itemsBefore = await listAppItems(client);
  const itemPostResponse = await client.sendRequest({
    url: URL_app, path: "/api/items", method: "POST",
    body: `{"name": "summary-probe"}`, dataOverride: { name: uniqueSuffix("summary-probe") },
  });
  assert.strictEqual(itemPostResponse.statusCode, 201, "app item create status code");
  const after = await readSummary(client);
  const itemsAfter = await listAppItems(client);
  assert.strictEqual(after.items - before.items, itemsAfter.length - itemsBefore.length, "summary follows the app's items");
  assert.ok(after.items >= before.items + 1, "items goes up by at least the one just added");
  assert.ok(itemsAfter.some((item) => item.id === json(itemPostResponse).id), "the new item is in the app's list");
});
