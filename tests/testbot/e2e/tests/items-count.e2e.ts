// GET /api/items/count answers {"count": <integer>} with the number of stored items.
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { addedSince, appUrl, stableSnapshot } from "../support/items-api";

test.describe("GET /api/items/count", () => {
  test("answers the number of items as a JSON integer without a sign-in", async ({ request }) => {
    // The request fixture sends no session cookie.
    const res = await request.get(`${appUrl}/api/items/count`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");
    const body = await res.json();
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);

    const snapshot = await stableSnapshot(request);
    expect(snapshot.count).toBe(snapshot.items.length);
  });

  test("goes up by exactly one for each item created", async ({ request }) => {
    const c0 = await stableSnapshot(request);

    const first = `count-${randomUUID()}`;
    const res1 = await request.post(`${appUrl}/api/items`, { data: { name: first } });
    expect(res1.status()).toBe(201);
    const created1 = await res1.json();

    const c1 = await stableSnapshot(request);
    const added1 = addedSince(c0, c1);
    expect(added1.filter((i) => i.id === created1.id).map((i) => i.name)).toEqual([first]);
    const others1 = added1.filter((i) => i.id !== created1.id).length;
    // One more than before (plus anything other tests added meanwhile, none when run alone).
    expect(c1.count - c0.count).toBe(1 + others1);
    expect(c1.count).toBe(c1.items.length);

    const second = `count-${randomUUID()}`;
    const res2 = await request.post(`${appUrl}/api/items`, { data: { name: second } });
    expect(res2.status()).toBe(201);
    const created2 = await res2.json();

    const c2 = await stableSnapshot(request);
    const added2 = addedSince(c1, c2);
    expect(added2.filter((i) => i.id === created2.id).map((i) => i.name)).toEqual([second]);
    const others2 = added2.filter((i) => i.id !== created2.id).length;
    expect(c2.count - c1.count).toBe(1 + others2);
    expect(c2.count).toBe(c2.items.length);
  });

  test("does not change when a create is refused", async ({ request }) => {
    const c0 = await stableSnapshot(request);

    const missing = await request.post(`${appUrl}/api/items`, { data: {} });
    expect(missing.status()).toBe(400);
    const notString = await request.post(`${appUrl}/api/items`, { data: { name: 123 } });
    expect(notString.status()).toBe(400);

    const c1 = await stableSnapshot(request);
    const added = addedSince(c0, c1);
    expect(added.filter((i) => i.name === "123")).toEqual([]);
    // Unchanged apart from what other tests added meanwhile (none when run alone).
    expect(c1.count - c0.count).toBe(added.length);
    expect(c1.count).toBe(c1.items.length);
  });
});
