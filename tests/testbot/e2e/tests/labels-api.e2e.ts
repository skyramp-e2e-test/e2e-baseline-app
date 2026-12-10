// Started from a Skyramp integration draft (POST /api/labels, GET /api/summary) for the label service (e2e-repo-3).
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import assert from "assert";
import { spawn } from "child_process";
import path from "path";
import { serviceUrl } from "../support/app-env";

const LABELS_URL = serviceUrl("SKYRAMP_TEST_SERVICE_URL_LABELS");
const APP_URL = serviceUrl("SKYRAMP_TEST_SERVICE_URL_APP");
// The label service's checkout, beside this one; LABELS_SERVICE_DIR points elsewhere.
const LABELS_DIR = process.env.LABELS_SERVICE_DIR || path.resolve(__dirname, "../../../../../e2e-repo-3");

const client = new SkyrampClient();

type Label = { id: number; name: string };

function json(response: { responseBody?: string }) {
  return JSON.parse(response.responseBody || "null");
}

async function listLabels(): Promise<Label[]> {
  const response = await client.sendRequest({ url: LABELS_URL, path: "/api/labels", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "GET /api/labels status");
  return json(response);
}

async function appItemCount(): Promise<number> {
  const response = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "GET app /api/items status");
  return json(response).length;
}

// The label list and the summary are shared state of one process: keep these in order.
test.describe.configure({ mode: "serial" });

test("GET /health on the label service answers 200 {status: ok}", async () => {
  const response = await client.sendRequest({ url: LABELS_URL, path: "/health", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "status code");
  expect(json(response)).toStrictEqual({ status: "ok" });
});

test("POST /api/labels creates a label with the trimmed name and lists it", async () => {
  const before = await listLabels();
  const name = uniqueSuffix("lbl");
  const response = await client.sendRequest({
    url: LABELS_URL,
    path: "/api/labels",
    method: "POST",
    body: JSON.stringify({ name: ` ${name} ` }),
    headers: { "Content-Type": "application/json" },
  });
  assert.strictEqual(response.statusCode, 201, "status code");
  const label: Label = json(response);
  expect(Number.isInteger(label.id)).toBe(true);
  expect(label).toStrictEqual({ id: label.id, name });

  const after = await listLabels();
  expect(after.length).toBe(before.length + 1);
  expect(after.filter((l) => l.id === label.id)).toStrictEqual([label]);
});

test("POST /api/labels without a usable name is refused", async () => {
  const before = await listLabels();
  for (const body of ["{}", '{"name": "  "}', '{"name": 3}']) {
    const response = await client.sendRequest({ url: LABELS_URL, path: "/api/labels", method: "POST", body, headers: { "Content-Type": "application/json" } });
    expect.soft(response.statusCode, `status for ${body}`).toBe(400);
    expect.soft(json(response), `body for ${body}`).toStrictEqual({ error: "name is required" });
  }
  expect(await listLabels()).toStrictEqual(before);
});

test("GET /api/summary counts the labels and the app's items", async () => {
  const labels = (await listLabels()).length;
  const items = await appItemCount();
  const summary = await client.sendRequest({ url: LABELS_URL, path: "/api/summary", method: "GET" });
  assert.strictEqual(summary.statusCode, 200, "status code");
  expect(json(summary)).toStrictEqual({ labels, items });

  const created = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name: uniqueSuffix("summary") }),
    headers: { "Content-Type": "application/json" },
  });
  assert.strictEqual(created.statusCode, 201, "app create status");
  const again = await client.sendRequest({ url: LABELS_URL, path: "/api/summary", method: "GET" });
  assert.strictEqual(again.statusCode, 200, "status code after create");
  expect(json(again)).toStrictEqual({ labels, items: items + 1 });
});

test("GET /api/summary answers 502 when the app cannot be reached", async ({ request }) => {
  const port = 3199;
  const child = spawn(process.execPath, ["src/server.js"], {
    cwd: LABELS_DIR,
    env: { ...process.env, PORT: String(port), ITEMS_URL: "http://localhost:1/api/items" },
    stdio: "ignore",
  });
  try {
    const url = `http://localhost:${port}`;
    await expect.poll(async () => {
      try {
        return (await request.get(`${url}/health`)).status();
      } catch {
        return 0;
      }
    }, { timeout: 15000 }).toBe(200);
    const response = await client.sendRequest({ url, path: "/api/summary", method: "GET" });
    expect(response.statusCode).toBe(502);
    expect(json(response)).toStrictEqual({ error: "items service unavailable" });
  } finally {
    child.kill();
  }
});
