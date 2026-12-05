// Tests of the e2e-repo-3 label service
// (started from a Skyramp integration draft: POST /api/labels, GET /api/labels, GET /api/summary).
import assert from "assert";
import { test } from "@skyramp/skyramp";
import { LABELS_URL, send, json, uniqueName } from "../support/app-api";

const labels = async () => {
  const reply = await send({ url: LABELS_URL, path: "/api/labels", method: "GET" });
  assert.strictEqual(reply.statusCode, 200, "GET /api/labels status");
  return json<Array<{ id: number; name: string }>>(reply);
};

test.describe("label service", () => {
  test("creates a label with a trimmed name and lists it", async () => {
    const health = await send({ url: LABELS_URL, path: "/health", method: "GET" });
    assert.strictEqual(health.statusCode, 200, "health status");
    assert.deepStrictEqual(json(health), { status: "ok" });

    const name = uniqueName("lbl");
    const reply = await send({ url: LABELS_URL, path: "/api/labels", method: "POST", body: { name: ` ${name} ` } });
    assert.strictEqual(reply.statusCode, 201, "status code");
    const body = json(reply);
    assert.ok(Number.isInteger(body.id), "id is an integer");
    assert.strictEqual(body.name, name, "name trimmed");
    assert.ok((await labels()).some((l) => l.id === body.id && l.name === name), "label listed");
  });
});
