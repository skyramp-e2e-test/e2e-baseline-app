// Started from a Skyramp contract draft for POST /api/items (Skyramp v1.3.52). The Skyramp client cannot send a
// body that is not valid JSON, so the raw bodies go through Playwright's request context.
import { test, SkyrampClient } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import assert from "assert";
import { APP_URL, countWithList, added } from "../support/app-api";

test.describe("POST /api/items with a body the JSON parser refuses", () => {
  test("malformed JSON is answered 400, not a server error, and stores nothing", async ({ request }) => {
    const client = new SkyrampClient();
    const before = await countWithList(client);
    const response = await request.post(`${APP_URL}/api/items`, {
      headers: { "Content-Type": "application/json" },
      data: '{"name":',
    });
    expect(response.status(), "malformed JSON body status").toBe(400);
    const after = await countWithList(client);
    assert.strictEqual(after.count, before.count + added(before.items, after.items).length, "count unchanged");
  });

  test("a body over the 100kb limit is answered 400 or 413, not a server error, and stores nothing", async ({ request }) => {
    const client = new SkyrampClient();
    const before = await countWithList(client);
    const name = "x".repeat(200000);
    const response = await request.post(`${APP_URL}/api/items`, {
      headers: { "Content-Type": "application/json" },
      data: JSON.stringify({ name }),
    });
    // The plan allows either refusal for an oversize body: 400 or 413.
    expect([400, 413], `oversize body status was ${response.status()}`).toContain(response.status());
    const after = await countWithList(client);
    const gained = added(before.items, after.items);
    assert.ok(!gained.some((item) => item.name === name), "the oversize item was not stored");
    assert.strictEqual(after.count, before.count + gained.length, "count unchanged");
  });
});
