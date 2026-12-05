// Started from a Skyramp contract draft for POST /api/items.
import { test } from "@skyramp/skyramp";
import { expect, request } from "@playwright/test";
import { APP_URL, createItem, deleteTestItems, json, listItems, send, uniqueName, Item } from "../support/app-api";

test.describe("items API", () => {
  test.afterAll(async () => {
    await deleteTestItems();
  });

  test("GET /api/items lists {id, name, created_at} objects in ascending id order", async () => {
    const first = await createItem(uniqueName("list-a"));
    const second = await createItem(uniqueName("list-b"));
    const response = await send(APP_URL, "GET", "/api/items");
    expect(response.statusCode).toBe(200);
    const items = json(response) as Item[];
    expect(Array.isArray(items)).toBe(true);
    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(["created_at", "id", "name"]);
      expect(Number.isInteger(item.id)).toBe(true);
      expect(typeof item.name).toBe("string");
      expect(new Date(item.created_at).toISOString()).toBe(item.created_at);
    }
    const ids = items.map((item) => item.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    expect(new Set(ids).size).toBe(ids.length);
    expect(items).toContainEqual(first);
    expect(items).toContainEqual(second);
    expect(ids.indexOf(first.id)).toBeLessThan(ids.indexOf(second.id));
  });

  test("POST /api/items with a valid name answers 201 with the trimmed item, which is then listed", async () => {
    const name = uniqueName("item");
    const response = await send(APP_URL, "POST", "/api/items", { body: { name: `  ${name}  ` } });
    expect(response.statusCode).toBe(201);
    const created = json(response) as Item;
    expect(Object.keys(created).sort()).toEqual(["created_at", "id", "name"]);
    expect(created.name).toBe(name);
    expect(Number.isInteger(created.id)).toBe(true);
    const listed = (await listItems()).filter((item) => item.id === created.id);
    expect(listed).toEqual([created]);
  });

  test("POST /api/items refuses an empty, blank or non-string name as missing", async () => {
    const before = await listItems();
    for (const name of ["", "   ", 123, null]) {
      const response = await send(APP_URL, "POST", "/api/items", { body: { name } });
      expect(response.statusCode, `name ${JSON.stringify(name)}`).toBe(400);
      expect(json(response)).toEqual({ error: "name is required" });
    }
    const after = await listItems();
    expect(after.length).toBe(before.length);
    expect(after.filter((item) => item.name === "123" || item.name.trim() === "")).toEqual([]);
  });

  test("POST /api/items with malformed or oversized JSON answers a 4xx, not 500", async () => {
    const ctx = await request.newContext();
    try {
      const before = await listItems();
      const malformed = await ctx.post(`${APP_URL}/api/items`, {
        headers: { "Content-Type": "application/json" },
        data: '{"name":',
      });
      expect(malformed.status()).toBe(400);
      const oversized = await ctx.post(`${APP_URL}/api/items`, {
        headers: { "Content-Type": "application/json" },
        data: JSON.stringify({ name: "x".repeat(110000) }),
      });
      expect([400, 413]).toContain(oversized.status());
      expect((await listItems()).length).toBe(before.length);
    } finally {
      await ctx.dispose();
    }
  });

  test("POST /api/items with a NUL character in the name is not answered with a server error", async () => {
    const ctx = await request.newContext();
    try {
      const prefix = uniqueName("nul");
      const before = await listItems();
      const response = await ctx.post(`${APP_URL}/api/items`, {
        headers: { "Content-Type": "application/json" },
        data: JSON.stringify({ name: `${prefix}a\u0000b` }),
      });
      expect(response.status()).toBeLessThan(500);
      const after = await listItems();
      if (response.status() === 201) {
        const created = (await response.json()) as Item;
        expect(created.name).not.toContain("\u0000");
        expect(after.filter((item) => item.id === created.id)).toEqual([created]);
      } else {
        expect(response.status()).toBe(400);
        expect(after.length).toBe(before.length);
      }
    } finally {
      await ctx.dispose();
    }
  });
});
