// e2e-repo-3's label service. Started from a Skyramp contract draft of GET /api/summary.
import { test, SkyrampClient } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { spawn, ChildProcess } from "child_process";
import * as path from "path";
import { APP_URL, JSON_HEADERS, LABELS_URL, body, createItem, uniqueName } from "../support/app-api";

// Labels live in the service's memory and items have no delete route: what these tests create stays until restart.
const LABELS_REPO = process.env.LABELS_REPO_DIR || path.resolve(__dirname, "../../../../../e2e-repo-3");

async function listLabels(client: SkyrampClient): Promise<any[]> {
  const response = await client.sendRequest({ url: LABELS_URL, path: "/api/labels", method: "GET" });
  expect(response.statusCode).toBe(200);
  return body(response);
}

async function postLabel(client: SkyrampClient, payload: unknown): Promise<any> {
  return client.sendRequest({
    url: LABELS_URL, path: "/api/labels", method: "POST", body: JSON.stringify(payload), headers: JSON_HEADERS,
  });
}

async function summary(client: SkyrampClient, url = LABELS_URL): Promise<any> {
  return client.sendRequest({ url, path: "/api/summary", method: "GET" });
}

test.describe("label service", () => {
  test("GET /health answers 200 {status: ok}", async () => {
    const response = await new SkyrampClient().sendRequest({ url: LABELS_URL, path: "/health", method: "GET" });
    expect(response.statusCode).toBe(200);
    expect(body(response)).toStrictEqual({ status: "ok" });
  });

  test("POST /api/labels creates a trimmed label that GET /api/labels lists", async () => {
    const client = new SkyrampClient();
    const name = uniqueName("L");
    const response = await postLabel(client, { name: ` ${name} ` });
    expect(response.statusCode).toBe(201);
    const label = body(response);
    expect(typeof label.id).toBe("number");
    expect(label).toStrictEqual({ id: label.id, name });

    const labels = await listLabels(client);
    expect(labels.filter((l) => l.id === label.id)).toStrictEqual([{ id: label.id, name }]);
    const ids = labels.map((l) => l.id);
    expect(ids).toStrictEqual([...ids].sort((a, b) => a - b));
  });

  test("POST /api/labels refuses a missing, blank or non-string name and stores nothing", async () => {
    const client = new SkyrampClient();
    const before = (await listLabels(client)).length;
    for (const payload of [{}, { name: "  " }, { name: 5 }]) {
      const response = await postLabel(client, payload);
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(body(response), JSON.stringify(payload)).toStrictEqual({ error: "name is required" });
    }
    expect((await listLabels(client)).length).toBe(before);
  });

  test("GET /api/summary reports the label count and the app's item count", async () => {
    const client = new SkyrampClient();
    const labels = await listLabels(client);
    const items = body(await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" }));
    const first = await summary(client);
    expect(first.statusCode).toBe(200);
    expect(body(first)).toStrictEqual({ labels: labels.length, items: items.length });

    await createItem(client, uniqueName("summary-item"));
    expect((await postLabel(client, { name: uniqueName("L") })).statusCode).toBe(201);
    const second = await summary(client);
    expect(second.statusCode).toBe(200);
    expect(body(second)).toStrictEqual({ labels: labels.length + 1, items: items.length + 1 });
  });

  test.describe("with the items service unreachable", () => {
    const port = 3101;
    let server: ChildProcess | undefined;

    test.beforeAll(async () => {
      server = spawn(process.execPath, ["src/server.js"], {
        cwd: LABELS_REPO,
        env: { ...process.env, PORT: String(port), ITEMS_URL: "http://127.0.0.1:9/api/items" },
        stdio: "ignore",
      });
      const client = new SkyrampClient();
      await expect.poll(async () => {
        try {
          return (await client.sendRequest({ url: `http://localhost:${port}`, path: "/health", method: "GET" })).statusCode;
        } catch {
          return 0;
        }
      }, { timeout: 15000 }).toBe(200);
    });

    test.afterAll(() => {
      server?.kill();
    });

    test("GET /api/summary answers 502 items service unavailable", async () => {
      const summaryGetResponse = await summary(new SkyrampClient(), `http://localhost:${port}`);
      expect(summaryGetResponse.statusCode).toBe(502);
      expect(body(summaryGetResponse)).toStrictEqual({ error: "items service unavailable" });
    });
  });
});
