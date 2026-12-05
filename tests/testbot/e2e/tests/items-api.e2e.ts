// Started from the Skyramp contract draft for POST /api/items. The app has no route to delete an item,
// so the items these tests create stay; each carries a run-unique name.
import { test, expect } from "@skyramp/skyramp";
import { APP_URL, authHeaders, send, uniqueName } from "../support/app-api";

async function listItems(): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const res = await send("GET", "/api/items");
  expect(res.status).toBe(200);
  return res.json;
}

test.describe("items API", () => {
  test("creating an item trims its name and returns it", async () => {
    const name = uniqueName("probe");
    const res = await send("POST", "/api/items", { body: { name: `  ${name}  ` } });
    expect(res.status).toBe(201);
    expect(Object.keys(res.json).sort()).toStrictEqual(["created_at", "id", "name"]);
    expect(res.json.name).toBe(name);
    expect(Number.isInteger(res.json.id)).toBe(true);
    expect(Number.isNaN(Date.parse(res.json.created_at))).toBe(false);
  });

  test("a missing, blank or non-string name is refused and nothing is stored", async () => {
    const marker = uniqueName("refused");
    const bodies: unknown[] = [{}, { name: "" }, { name: "   " }, { name: 123 }, { name: null }, { name: [marker] }];
    for (const body of bodies) {
      const res = await send("POST", "/api/items", { body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.json, JSON.stringify(body)).toStrictEqual({ error: "name is required" });
    }
    expect((await listItems()).filter((i) => i.name.includes(marker))).toHaveLength(0);
  });

  test("a created item is listed in ascending id order", async () => {
    const created = await send("POST", "/api/items", { body: { name: uniqueName("listed") } });
    expect(created.status).toBe(201);
    const items = await listItems();
    expect(Array.isArray(items)).toBe(true);
    for (let i = 1; i < items.length; i++) expect(items[i].id).toBeGreaterThan(items[i - 1].id);
    expect(items.filter((i) => i.id === created.json.id)).toStrictEqual([created.json]);
  });

  test("a malformed JSON body is a client error and nothing is stored", async ({ request }) => {
    const headers = { ...authHeaders(), "Content-Type": "application/json" };
    const marker = uniqueName("oversize");
    const unparseable = await request.post(`${APP_URL}/api/items`, { headers, data: '{"name":' });
    expect(unparseable.status(), "unparseable JSON").toBe(400);
    const nonObject = await request.post(`${APP_URL}/api/items`, { headers, data: '"s"' });
    expect(nonObject.status(), "non-object JSON").toBe(400);
    const oversize = await request.post(`${APP_URL}/api/items`, {
      headers,
      data: JSON.stringify({ name: marker + "x".repeat(200000) }),
    });
    expect([400, 413], "body over the parser limit").toContain(oversize.status());
    const items = await (await request.get(`${APP_URL}/api/items`, { headers: authHeaders() })).json();
    expect(items.filter((i: { name: string }) => i.name.startsWith(marker))).toHaveLength(0);
  });

  test("a name containing a NUL character is not a server error", async () => {
    const name = `${uniqueName("nul")}a\u0000b`;
    const res = await send("POST", "/api/items", { body: { name } });
    expect(res.status).toBeLessThan(500);
    if (res.status === 201) {
      expect(res.json.name).toBe(name);
      expect((await listItems()).filter((i) => i.id === res.json.id)).toHaveLength(1);
    } else {
      expect(res.status).toBe(400);
    }
  });

});
