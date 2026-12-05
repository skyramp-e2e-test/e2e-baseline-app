// Contract tests for the e2e-repo-3 label service and its summary of this app's items.
// Started from a Skyramp contract draft (skyramp generate contract rest .../api/labels --method POST).
import { test, SkyrampClient } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { LABELS_URL, authHeaders } from "../support/app-client";

async function get(client: SkyrampClient, url: string, p: string) {
  return client.sendRequest({ url, path: p, method: "GET", headers: authHeaders() });
}

test("label service health answers status ok", async () => {
  const client = new SkyrampClient();
  const res = await get(client, LABELS_URL, "/health");
  expect(res.statusCode).toBe(200);
  expect(JSON.parse(res.responseBody)).toStrictEqual({ status: "ok" });
});
