// The label service's GET /api/summary against e2e-baseline-app's GET /api/items/count.
// Started from Skyramp draft summary.spec.js.
import { test } from "@playwright/test";
import assert from "assert";
import { json, listItems, send } from "../support/app-api";
import { labelsGet } from "../support/label-service";

/** Reads `read` between two reads of the app's item list, keeping a reading where the list did not change. */
async function withStableItems<T>(read: () => Promise<T>): Promise<{ value: T; items: number }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const first = (await listItems()).length;
    const value = await read();
    const items = (await listItems()).length;
    if (first === items) return { value, items };
  }
  throw new Error("the app's item list kept changing");
}

test.describe("summary", () => {
  test("the summary's item total agrees with the app's GET /api/items/count", async () => {
    const res = await withStableItems(async () => {
      const summary = await labelsGet("/api/summary");
      assert.strictEqual(summary.statusCode, 200);
      return { s: json(summary), c: json(await send("GET", "/api/items/count")) };
    });
    assert.strictEqual(res.value.s.items, res.items, "summary items equal the app's listed items");
    assert.strictEqual(res.value.c.count, res.value.s.items, "app count agrees with the summary's items");
  });
});
