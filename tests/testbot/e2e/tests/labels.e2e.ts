// Contract tests for the e2e-repo-3 label service, which reads e2e-baseline-app's items. Started from a Skyramp contract draft.
import assert from "assert";
import { randomUUID } from "crypto";
import { LABELS_URL, send } from "../support/app-api";
const { test } = require("@skyramp/skyramp");

async function labels(): Promise<Array<{ id: number; name: string }>> {
  const res = await send({ url: LABELS_URL, path: "/api/labels", method: "GET" });
  assert.strictEqual(res.status, 200, "GET /api/labels status");
  return res.json;
}

function postLabel(body: unknown) {
  return send({
    url: LABELS_URL,
    path: "/api/labels",
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

test("POST /api/labels creates a label from a trimmed name and GET /api/labels lists it", async () => {
  const name = `tb-lbl-${randomUUID()}`;
  const res = await postLabel({ name: ` ${name} ` });
  assert.strictEqual(res.status, 201, "status code");
  assert.ok(Number.isInteger(res.json.id), "integer id");
  assert.deepStrictEqual(res.json, { id: res.json.id, name });
  assert.deepStrictEqual((await labels()).find((l) => l.id === res.json.id), { id: res.json.id, name });
});
