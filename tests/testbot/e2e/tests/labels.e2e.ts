// e2e-repo-3 label service. Started from a Skyramp contract draft for POST /api/labels (Skyramp v1.3.52), then strengthened.
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { LABELS_URL, body } from "../support/app-api";

test.describe("label service", () => {
  test("POST /api/labels creates a label that GET /api/labels lists; a missing name is refused", async () => {
    const client = new SkyrampClient();
    const name = `lbl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // Expected Response Body
    const expectedLabelsPostResponseBody = `{
        "id": 1,
        "name": "lbl"
    }`;

    const labelsPostResponse = await client.sendRequest({
      url: LABELS_URL,
      path: "/api/labels",
      method: "POST",
      body: JSON.stringify({ name }),
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(labelsPostResponse.statusCode, 201, "status code");
    assert.ok(checkSchema(labelsPostResponse, expectedLabelsPostResponseBody), "schema should match");
    const created = body(labelsPostResponse);
    assert.strictEqual(created.name, name);
    assert.ok(Number.isInteger(created.id));

    const listResponse = await client.sendRequest({ url: LABELS_URL, path: "/api/labels", method: "GET" });
    assert.strictEqual(listResponse.statusCode, 200);
    assert.deepStrictEqual(body(listResponse).find((label: { id: number }) => label.id === created.id), { id: created.id, name });

    const refused = await client.sendRequest({
      url: LABELS_URL,
      path: "/api/labels",
      method: "POST",
      body: "{}",
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(refused.statusCode, 400);
    assert.deepStrictEqual(body(refused), { error: "name is required" });
  });
});
