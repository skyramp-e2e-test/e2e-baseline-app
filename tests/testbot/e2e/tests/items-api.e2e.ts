// Items API of e2e-baseline-app: GET /api/items, POST /api/items, GET /api/items/count.
// Started from a Skyramp contract draft of POST /api/items. The app has no delete route, so created items stay.
import { test } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { APP_URL, Item, itemCount, json, listItems, send, uniqueName, JSON_TYPE } from "../support/app-api";

async function postItem(body: unknown) {
  return send("POST", "/api/items", { body: JSON.stringify(body), headers: JSON_TYPE });
}

test.describe("GET /api/items", () => {
  test("returns the items as a JSON array ordered by id", async () => {
    const created = json(await postItem({ name: uniqueName("list-item") })) as Item;
    const res = await send("GET", "/api/items");
    expect(res.statusCode).toBe(200);
    const items = json(res) as Item[];
    expect(Array.isArray(items)).toBe(true);
    for (const item of items) {
      expect(typeof item.id).toBe("number");
      expect(typeof item.name).toBe("string");
      expect(typeof item.created_at).toBe("string");
    }
    for (let i = 1; i < items.length; i++) expect(items[i].id).toBeGreaterThan(items[i - 1].id);
    expect(items.find((i) => i.id === created.id)).toEqual(created);
  });
});

test.describe("POST /api/items", () => {
  test("creates an item with a valid name and lists it", async () => {
    const name = uniqueName("plan-item");
    const res = await postItem({ name });
    expect(res.statusCode).toBe(201);
    const body = json(res) as Item;
    expect(typeof body.id).toBe("number");
    expect(body.name).toBe(name);
    expect(typeof body.created_at).toBe("string");
    const stored = (await listItems()).find((i) => i.id === body.id);
    expect(stored).toBeDefined();
    expect(stored!.name).toBe(name);
  });

  test("refuses empty, whitespace-only and non-string names like a missing one", async () => {
    const before = await itemCount();
    for (const name of ["", "   ", 123, null, ["a"]]) {
      const res = await postItem({ name });
      expect(res.statusCode, JSON.stringify(name)).toBe(400);
      expect(json(res), JSON.stringify(name)).toStrictEqual({ error: "name is required" });
    }
    expect(await itemCount()).toBe(before);
  });

  test("a name with a NUL character is not a server error", async () => {
    const before = await itemCount();
    const res = await postItem({ name: "a\u0000b" });
    expect(res.statusCode, res.responseBody).not.toBe(500);
    if (res.statusCode === 201) {
      const body = json(res) as Item;
      expect(body.name).not.toContain("\u0000");
      expect((await listItems()).find((i) => i.id === body.id)?.name).toBe(body.name);
    } else {
      expect(res.statusCode).toBe(400);
      expect(typeof (json(res) as { error: unknown }).error).toBe("string");
      expect(await itemCount()).toBe(before);
    }
  });
});

// Raw bodies the Skyramp client refuses to send (it validates JSON), so these go through Playwright's request client.
test.describe("POST /api/items with a body that is not a valid item object", () => {
  test("a truncated JSON body is a 400 client error and stores nothing", async ({ request }) => {
    const before = await itemCount();
    const res = await request.post(`${APP_URL}/api/items`, { headers: JSON_TYPE, data: '{"name": ' });
    expect(res.status(), await res.text()).toBe(400);
    expect(await itemCount()).toBe(before);
  });

  test("a JSON string instead of an object is a 400 client error and stores nothing", async ({ request }) => {
    const before = await itemCount();
    const res = await request.post(`${APP_URL}/api/items`, { headers: JSON_TYPE, data: '"just a string"' });
    expect(res.status(), await res.text()).toBe(400);
    expect(await itemCount()).toBe(before);
  });

  test("a body over the 100kb limit is a 413 or 400 client error and stores nothing", async ({ request }) => {
    const before = await itemCount();
    const res = await request.post(`${APP_URL}/api/items`, {
      headers: JSON_TYPE,
      data: JSON.stringify({ name: "a".repeat(200000) }),
    });
    expect([400, 413], `status ${res.status()}: ${await res.text()}`).toContain(res.status());
    expect(await itemCount()).toBe(before);
  });
});

test.describe("GET /api/items/count", () => {
  test("equals the length of the item list", async () => {
    const items = await listItems();
    const res = await send("GET", "/api/items/count");
    expect(res.statusCode).toBe(200);
    const body = json(res) as { count: unknown };
    expect(typeof body.count).toBe("number");
    expect(body).toStrictEqual({ count: items.length });
  });

});
