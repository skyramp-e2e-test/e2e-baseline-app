// Started from a Skyramp contract-test draft (POST /api/items, 400). The Skyramp client only sends valid JSON, so the
// malformed bodies go through Playwright's request client; counts are read with the Skyramp client.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { itemCount, serviceUrl } from "../support/app-api";

const URL = serviceUrl("SKYRAMP_TEST_SERVICE_URL_APP");

test("malformed or oversized request bodies are refused as client errors, not 500", async ({ playwright }) => {
  const client = new SkyrampClient();
  const request = await playwright.request.newContext({ baseURL: URL, maxRedirects: 0 });
  try {
    const before = await itemCount(client, URL);
    for (const data of ['{"name":', "notjson"]) {
      const response = await request.post("/api/items", { headers: { "Content-Type": "application/json" }, data });
      assert.strictEqual(response.status(), 400, `POST /api/items ${data} status`);
    }
    const oversized = await request.post("/api/items", {
      headers: { "Content-Type": "application/json" },
      data: JSON.stringify({ name: "a".repeat(200000) }),
    });
    assert.ok([400, 413].includes(oversized.status()), `oversized body status ${oversized.status()}`);

    const login = await request.post("/login", { headers: { "Content-Type": "application/json" }, data: "{bad" });
    const location = login.headers()["location"];
    assert.ok(
      login.status() === 400 || (login.status() === 303 && location === "/login?error=1"),
      `malformed login answered ${login.status()} ${location ?? ""}`,
    );
    assert.ok(!/session=/.test(login.headers()["set-cookie"] ?? ""), "no session cookie");
    assert.strictEqual(await itemCount(client, URL), before, "item count unchanged");
  } finally {
    await request.dispose();
  }
});
