// The label service's health, list and create.
// Started from Skyramp draft labels.spec.js (GET /health -> POST /api/labels -> GET /api/labels -> POST {}).
import { test } from "@playwright/test";
import assert from "assert";
import { randomUUID } from "crypto";
import { json } from "../support/app-api";
import { labelsGet, labelsPostJson } from "../support/label-service";

test.describe("labels", () => {
  test("health answers ok, a label is created and listed, a missing name is refused", async () => {
    const health = await labelsGet("/health");
    assert.strictEqual(health.statusCode, 200);
    assert.deepStrictEqual(json(health), { status: "ok" });

    const name = `l-${randomUUID()}`;
    const created = await labelsPostJson("/api/labels", { name: ` ${name} ` });
    assert.strictEqual(created.statusCode, 201);
    const label = json(created);
    assert.strictEqual(typeof label.id, "number");
    assert.deepStrictEqual(label, { id: label.id, name });

    const listed = await labelsGet("/api/labels");
    assert.strictEqual(listed.statusCode, 200);
    assert.deepStrictEqual(json<any[]>(listed).find((l) => l.id === label.id), { id: label.id, name });

    const refused = await labelsPostJson("/api/labels", {});
    assert.strictEqual(refused.statusCode, 400);
    assert.deepStrictEqual(json(refused), { error: "name is required" });
    const after = json<any[]>(await labelsGet("/api/labels"));
    assert.ok(after.every((l) => typeof l.name === "string" && l.name !== ""), "no label without a name was stored");
  });
});
