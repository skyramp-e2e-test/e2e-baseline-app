// e2e-repo-3 label service: health, refusing and creating labels.
// Started from a Skyramp contract draft for POST /api/labels.
import assert from "assert";
import { test, checkSchema } from "@skyramp/skyramp";
import { LABELS_URL, json, send, uniqueName } from "../app-api";

interface Label {
  id: number;
  name: string;
}

async function getLabels(): Promise<Label[]> {
  return json<Label[]>(await send("GET", "/api/labels", { url: LABELS_URL }));
}

test("label service is healthy, refuses a blank label, and creates a label the list then includes", async () => {
  const health = await send("GET", "/health", { url: LABELS_URL });
  assert.strictEqual(health.statusCode, 200, "health status");
  assert.deepStrictEqual(json(health), { status: "ok" });

  const beforeRefused = await getLabels();
  for (const body of [{}, { name: "   " }]) {
    const refused = await send("POST", "/api/labels", {
      url: LABELS_URL,
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(refused.statusCode, 400, `status for ${JSON.stringify(body)}`);
    assert.deepStrictEqual(json(refused), { error: "name is required" });
  }
  const afterRefused = await getLabels();
  const knownRefused = new Set(beforeRefused.map((l) => l.id));
  assert.ok(afterRefused.filter((l) => !knownRefused.has(l.id)).every((l) => l.name.trim() !== ""), "no blank label stored");

  const name = uniqueName("l");
  const before = await getLabels();
  const response = await send("POST", "/api/labels", {
    url: LABELS_URL,
    body: JSON.stringify({ name: `  ${name}  ` }),
    headers: { "Content-Type": "application/json" },
  });
  assert.strictEqual(response.statusCode, 201, "status code");
  assert.ok(checkSchema(response, `{"id": 1, "name": "l1"}`), "schema should match");
  const label = json<Label>(response);
  assert.deepStrictEqual(Object.keys(label).sort(), ["id", "name"]);
  assert.strictEqual(label.name, name);
  const after = await getLabels();
  assert.deepStrictEqual(after.find((l) => l.id === label.id), label);
  assert.ok(!before.some((l) => l.id === label.id), "label is new");
});
