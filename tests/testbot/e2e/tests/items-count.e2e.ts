// Started from a Skyramp contract draft for GET /api/items/count.
// These tests empty the items table, so they run in order in one worker (playwright.config.ts sets workers: 1); each test arranges its own state, so one failure does not skip the rest.
import { test } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { countItems, createItem, deleteTestItems, listItems, send, APP_URL, truncateItems, uniqueName } from "../support/app-api";

test.describe("GET /api/items/count", () => {
  test.afterAll(async () => {
    await deleteTestItems();
  });

  test("with items stored, count equals the length of GET /api/items", async () => {
    await createItem(uniqueName("count-seed"));
    const items = await listItems();
    const { statusCode, body } = await countItems();
    expect(statusCode).toBe(200);
    expect(body).toEqual({ count: items.length });
  });

  test("one create raises the count by exactly 1 and it still equals the list length", async () => {
    const before = (await countItems()).body as { count: number };
    await createItem(uniqueName("count-inc"));
    const after = (await countItems()).body as { count: number };
    const items = await listItems();
    expect(after.count).toBe(before.count + 1);
    expect(after.count).toBe(items.length);
  });

  test("with the items table empty, count is 0", async () => {
    await truncateItems();
    const items = await listItems();
    expect(items).toEqual([]);
    const { statusCode, body } = await countItems();
    expect(statusCode).toBe(200);
    expect(body).toEqual({ count: items.length });
  });

  test("with two new items stored, count equals the length of GET /api/items", async () => {
    await createItem(uniqueName("count-two-a"));
    await createItem(uniqueName("count-two-b"));
    const items = await listItems();
    const { statusCode, body } = await countItems();
    expect(statusCode).toBe(200);
    expect(body).toEqual({ count: items.length });
  });

  test("from an empty table, one create takes the count from 0 to 1", async () => {
    await truncateItems();
    const before = (await countItems()).body as { count: number };
    expect(before).toEqual({ count: 0 });
    await createItem(uniqueName("count-first"));
    const after = (await countItems()).body as { count: number };
    const items = await listItems();
    expect(after).toEqual({ count: 1 });
    expect(after.count).toBe(before.count + 1);
    expect(after.count).toBe(items.length);
  });

  test("after emptying the table again, count matches the empty list", async () => {
    await truncateItems();
    const items = await listItems();
    const { statusCode, body } = await countItems();
    expect(statusCode).toBe(200);
    expect(body).toEqual({ count: items.length });
    expect(body).toEqual({ count: 0 });
  });

  test("a rejected create (missing name) leaves the count unchanged", async () => {
    const before = (await countItems()).body as { count: number };
    const rejected = await send(APP_URL, "POST", "/api/items", { body: {} });
    expect(rejected.statusCode).toBe(400);
    const after = (await countItems()).body as { count: number };
    expect(after.count).toBe(before.count);
  });
});
