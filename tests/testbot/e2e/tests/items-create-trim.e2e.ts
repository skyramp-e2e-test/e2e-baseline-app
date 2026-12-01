// POST /api/items: item names are saved without leading and trailing spaces (EWA-7 AC1).
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { addedSince, appUrl, listItems, stableSnapshot } from "../support/items-api";

test.describe("POST /api/items name trimming", () => {
  test("saves a name with surrounding spaces without them", async ({ request }) => {
    const name = `trim-${randomUUID()}`;
    const padded = `   ${name}   `;

    const res = await request.post(`${appUrl}/api/items`, { data: { name: padded } });
    expect(res.status()).toBe(201);
    const created = await res.json();
    expect(created.name).toBe(name);
    expect(Number.isInteger(created.id)).toBe(true);

    // Read back from storage, so a trim applied only to the response would fail.
    const items = await listItems(request);
    const stored = items.filter((i) => i.id === created.id);
    expect(stored.map((i) => i.name)).toEqual([name]);
    expect(items.filter((i) => i.name === name)).toHaveLength(1);
    expect(items.filter((i) => i.name === padded)).toHaveLength(0);
  });

  test("keeps the spaces inside a name", async ({ request }) => {
    const name = `Big   box ${randomUUID()}`;

    const res = await request.post(`${appUrl}/api/items`, { data: { name: `  ${name}  ` } });
    expect(res.status()).toBe(201);
    const created = await res.json();
    expect(created.name).toBe(name);

    const items = await listItems(request);
    expect(items.filter((i) => i.id === created.id).map((i) => i.name)).toEqual([name]);
  });

  test("refuses a name made only of spaces the same way as a missing name and saves nothing", async ({ request }) => {
    const before = await stableSnapshot(request);

    const blank = await request.post(`${appUrl}/api/items`, { data: { name: "     " } });
    expect(blank.status()).toBe(400);
    expect(await blank.json()).toEqual({ error: "name is required" });

    const missing = await request.post(`${appUrl}/api/items`, { data: {} });
    expect(missing.status()).toBe(400);
    expect(await missing.json()).toEqual({ error: "name is required" });

    const after = await stableSnapshot(request);
    const added = addedSince(before, after);
    // Nothing this test sent was saved: no blank or empty name appeared.
    expect(added.filter((i) => i.name.trim() === "")).toEqual([]);
    // The count moved only by what other tests added meanwhile (none when run alone).
    expect(after.count - before.count).toBe(added.length);
    expect(after.count).toBe(after.items.length);
  });
});
