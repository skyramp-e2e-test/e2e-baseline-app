// Started from a Skyramp contract draft of POST /api/labels on the labels service (e2e-repo-3).
import { test, expect } from "@skyramp/skyramp";
import { LABELS_URL, client, parseBody, unique } from "../support/app-api";

async function postLabel(body: unknown) {
  return client.sendRequest({
    url: LABELS_URL,
    path: "/api/labels",
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

async function listLabels(): Promise<{ id: number; name: string }[]> {
  return parseBody(await client.sendRequest({ url: LABELS_URL, path: "/api/labels", method: "GET" }));
}

test.describe("labels service", () => {
  test("creates a label, lists it, and refuses one without a name", async () => {
    const name = unique("l");
    const created = await postLabel({ name: `  ${name} ` });
    expect(created.statusCode).toBe(201);
    const label = parseBody(created);
    expect(Object.keys(label).sort()).toEqual(["id", "name"]);
    expect(label.name).toBe(name);
    expect(Number.isInteger(label.id)).toBe(true);
    expect((await listLabels()).filter((l) => l.id === label.id)).toEqual([{ id: label.id, name }]);
    for (const bad of [{}, { name: "  " }]) {
      const refused = await postLabel(bad);
      expect(refused.statusCode, JSON.stringify(bad)).toBe(400);
      expect(parseBody(refused), JSON.stringify(bad)).toEqual({ error: "name is required" });
    }
  });
});
