// Started from a Skyramp contract draft for POST /api/labels (the e2e-repo-3 label service).
import { test, checkSchema } from "@skyramp/skyramp";
import type { SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { LABELS_URL, body, newClient, send, unique } from "../support/http";

const expectedLabelsPostResponseBody = `{
  "id": 1,
  "name": "tag"
}`;

async function listLabels(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
  const resp = await send(client, "GET", "/api/labels", { url: LABELS_URL });
  assert.strictEqual(resp.statusCode, 200, "GET /api/labels status");
  return body(resp);
}

test.describe("label service", () => {
  test("health, create and list labels; a missing name is refused", async () => {
    const client = newClient();
    const health = await send(client, "GET", "/health", { url: LABELS_URL });
    assert.strictEqual(health.statusCode, 200, "health status");
    assert.deepStrictEqual(body(health), { status: "ok" });

    const name = unique("tag");
    const labelsPostResponse = await send(client, "POST", "/api/labels", { url: LABELS_URL, body: { name: ` ${name} ` } });
    assert.strictEqual(labelsPostResponse.statusCode, 201, "status code");
    assert.ok(checkSchema(labelsPostResponse, expectedLabelsPostResponseBody), "schema should match");
    const created = body(labelsPostResponse);
    assert.strictEqual(created.name, name, "name is trimmed");
    assert.ok(Number.isInteger(created.id), "id is an integer");
    assert.deepStrictEqual((await listLabels(client)).find((label) => label.id === created.id), { id: created.id, name });

    const before = await listLabels(client);
    for (const requestBody of [{}, { name: "  " }]) {
      const resp = await send(client, "POST", "/api/labels", { url: LABELS_URL, body: requestBody });
      assert.strictEqual(resp.statusCode, 400, `status for ${JSON.stringify(requestBody)}`);
      assert.deepStrictEqual(body(resp), { error: "name is required" });
    }
    const after = await listLabels(client);
    const beforeIds = new Set(before.map((label) => label.id));
    assert.deepStrictEqual(after.filter((label) => !beforeIds.has(label.id) && label.name.trim() === ""), [], "nothing stored");
  });
});
