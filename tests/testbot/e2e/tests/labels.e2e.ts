// The e2e-repo-3 label service, which reads this app's items. Started from a Skyramp integration draft.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { LABELS_URL, authHeaders, json, listItems } from "../support/services";

async function listLabels(): Promise<Array<{ id: number; name: string }>> {
  const client = new SkyrampClient();
  const labelsGetResponse = await client.sendRequest({ url: LABELS_URL, path: "/api/labels", method: "GET", headers: authHeaders() });
  assert.strictEqual(labelsGetResponse.statusCode, 200, "GET /api/labels status code");
  return json(labelsGetResponse);
}

test("GET /api/summary reports the label count and the app's item count", async () => {
  const items = await listItems();
  const client = new SkyrampClient();
  const summaryGetResponse = await client.sendRequest({ url: LABELS_URL, path: "/api/summary", method: "GET", headers: authHeaders() });
  const labels = await listLabels();
  assert.strictEqual(summaryGetResponse.statusCode, 200, "status code");
  const summary = json(summaryGetResponse);
  assert.deepStrictEqual(Object.keys(summary).sort(), ["items", "labels"]);
  assert.strictEqual(summary.items, items.length, "items equals the length of the app's GET /api/items");
  assert.strictEqual(summary.labels, labels.length, "labels equals the length of GET /api/labels");
});
