// Started from the Skyramp contract draft for POST /api/labels on the e2e-repo-3 label service.
// The label service keeps labels in memory and has no delete route: labels made here last until it restarts.
import { test, expect } from "@skyramp/skyramp";
import { LABELS_URL, send, uniqueName } from "../support/app-api";

const labels = (method: string, path: string, body?: unknown) => send(method, path, { url: LABELS_URL, body });

test.describe("label service", () => {
  test("creating a label trims its name and lists it", async () => {
    const name = uniqueName("l");
    const res = await labels("POST", "/api/labels", { name: ` ${name} ` });
    expect(res.status).toBe(201);
    expect(Number.isInteger(res.json.id)).toBe(true);
    expect(res.json).toStrictEqual({ id: res.json.id, name });
    const list = await labels("GET", "/api/labels");
    expect(list.status).toBe(200);
    expect(list.json.filter((l: { id: number }) => l.id === res.json.id)).toStrictEqual([{ id: res.json.id, name }]);
  });

});
