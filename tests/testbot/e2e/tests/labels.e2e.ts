// Started from a Skyramp contract draft for POST /api/labels on the e2e-repo-3 label service.
import { test } from "@playwright/test";
import { checkSchema, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";
import { LABELS_URL, json, send } from "../support/app-api";

const expectedLabelsPostResponseBody = `{
    "id": 1,
    "name": "lbl"
}`;

async function listLabels(): Promise<{ id: number; name: string }[]> {
  const r = await send({ url: LABELS_URL, path: "/api/labels", method: "GET" });
  assert.strictEqual(r.statusCode, 200, "GET /api/labels status");
  return json(r);
}

test.describe("label service", () => {
  test("POST /api/labels creates a label, trimmed; a missing name is refused", async () => {
    const name = uniqueSuffix("lbl");
    const labelsPostResponse = await send({
      url: LABELS_URL,
      path: "/api/labels",
      method: "POST",
      body: JSON.stringify({ name: ` ${name} ` }),
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(labelsPostResponse.statusCode, 201, "status code");
    assert.ok(checkSchema(labelsPostResponse, expectedLabelsPostResponseBody), "schema should match");
    const created = json(labelsPostResponse);
    assert.strictEqual(created.name, name, "name is trimmed");
    assert.ok(Number.isInteger(created.id));

    const refused = await send({ url: LABELS_URL, path: "/api/labels", method: "POST", body: "{}", headers: { "Content-Type": "application/json" } });
    assert.strictEqual(refused.statusCode, 400);
    assert.deepStrictEqual(json(refused), { error: "name is required" });

    assert.ok((await listLabels()).some((l) => l.id === created.id && l.name === name), "created label is listed");
  });
});
