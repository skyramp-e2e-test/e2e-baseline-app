// Started from a Skyramp integration-test draft (POST /api/labels, GET /api/labels, GET /api/summary).
// The labels service keeps labels in memory and has no delete route; the labels these tests make are named "testbot-label-…".
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";
import { bodyJson, serviceUrl } from "../support/app-api";

const URL_labels = serviceUrl("SKYRAMP_TEST_SERVICE_URL_LABELS");

test.describe.configure({ mode: "serial" });

async function listLabels(client: SkyrampClient): Promise<any[]> {
  const response = await client.sendRequest({ url: URL_labels, path: "/api/labels", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "GET /api/labels status");
  return bodyJson(response);
}

test("labels service health check, label create and list", async () => {
  const client = new SkyrampClient();
  const health = await client.sendRequest({ url: URL_labels, path: "/health", method: "GET" });
  assert.strictEqual(health.statusCode, 200);
  assert.deepStrictEqual(bodyJson(health), { status: "ok" });

  const name = uniqueSuffix("testbot-label");
  const labelsPostResponse = await client.sendRequest({
    url: URL_labels,
    path: "/api/labels",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: ` ${name} ` }),
  });
  assert.strictEqual(labelsPostResponse.statusCode, 201, "status code");
  const created = bodyJson(labelsPostResponse);
  assert.deepStrictEqual(Object.keys(created).sort(), ["id", "name"]);
  assert.ok(Number.isInteger(created.id));
  assert.strictEqual(created.name, name);
  assert.deepStrictEqual((await listLabels(client)).filter((label) => label.name === name), [created]);
});

