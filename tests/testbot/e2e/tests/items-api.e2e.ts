// POST /api/items: item names are saved without leading and trailing spaces (EWA-7 AC1).
import { test, expect } from "@skyramp/skyramp";
import type { APIRequestContext } from "@playwright/test";
import { appUrl, uniqueSuffix } from "../support/items-data";

type Item = { id: number; name: string; created_at: string };

async function createItem(request: APIRequestContext, name: string) {
  const response = await request.post(`${appUrl}/api/items`, { data: { name } });
  return { status: response.status(), body: (await response.json()) as Item };
}

async function readBack(request: APIRequestContext, id: number): Promise<Item[]> {
  const response = await request.get(`${appUrl}/api/items`);
  expect(response.status()).toBe(200);
  const items = (await response.json()) as Item[];
  return items.filter((item) => item.id === id);
}

test.describe("POST /api/items trims item names", () => {
  test("a name with leading and trailing spaces is saved and returned without them", async ({ request }) => {
    const expected = `trim-${uniqueSuffix()}`;
    const { status, body } = await createItem(request, `   ${expected}   `);
    expect(status).toBe(201);
    expect(body.name).toBe(expected);
    expect(typeof body.id).toBe("number");

    const stored = await readBack(request, body.id);
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe(expected);
  });

  test("spaces inside the name are kept when the outer ones are removed", async ({ request }) => {
    const expected = `inner  space-${uniqueSuffix()}`;
    const { status, body } = await createItem(request, `  ${expected}  `);
    expect(status).toBe(201);
    expect(body.name).toBe(expected);

    const stored = await readBack(request, body.id);
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe(expected);
  });

  test("a name without surrounding spaces is saved unchanged", async ({ request }) => {
    const expected = `plain-${uniqueSuffix()}`;
    const { status, body } = await createItem(request, expected);
    expect(status).toBe(201);
    expect(body.name).toBe(expected);

    const stored = await readBack(request, body.id);
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe(expected);
  });
});
