// EWA-7 AC1: POST /api/items against the running app.
import { test, expect, APIRequestContext } from "@playwright/test";

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

type Item = { id: number; name: string; created_at: string };

function uniqueName(label: string): string {
  return `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return res.json();
}

async function readCount(request: APIRequestContext): Promise<number> {
  const res = await request.get(`${baseUrl}/api/items/count`);
  expect(res.status()).toBe(200);
  return (await res.json()).count;
}

test.describe("POST /api/items name handling", () => {
  test("saves a padded name without its outer whitespace", async ({ request }) => {
    // EWA-7 AC1
    const name = uniqueName("Trim Lamp");
    const res = await request.post(`${baseUrl}/api/items`, { data: { name: `  ${name}   ` } });
    expect(res.status()).toBe(201);
    const created: Item = await res.json();
    expect(created.name).toBe(name);
    expect(typeof created.id).toBe("number");

    const items = await listItems(request);
    const stored = items.filter((i) => i.id === created.id);
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe(name);
    expect(items.filter((i) => i.name === `  ${name}   `)).toHaveLength(0);
  });

  test("spaces inside the name are kept", async ({ request }) => {
    // EWA-7 AC1
    const head = uniqueName("Inner");
    const res = await request.post(`${baseUrl}/api/items`, { data: { name: `  ${head}  inner ` } });
    expect(res.status()).toBe(201);
    const created: Item = await res.json();
    expect(created.name).toBe(`${head}  inner`);

    const stored = (await listItems(request)).filter((i) => i.id === created.id);
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe(`${head}  inner`);
  });

  test("a name of only spaces is refused and nothing is saved", async ({ request }) => {
    // EWA-7 AC1
    // The package runs one worker (playwright.config.ts), so no other test adds items meanwhile.
    const before = await listItems(request);
    const countBefore = await readCount(request);

    const res = await request.post(`${baseUrl}/api/items`, { data: { name: "    " } });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: "name is required" });

    const after = await listItems(request);
    expect(after).toHaveLength(before.length);
    expect(await readCount(request)).toBe(countBefore);
    expect(after.filter((i) => i.name.trim() === "")).toHaveLength(0);
  });
});
