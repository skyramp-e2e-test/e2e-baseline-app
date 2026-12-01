// Shared calls to the app's items API for the Testbot tests.
// The app has no route to delete an item: what these tests add is removed by .skyramp/cleanup/items.sh,
// which matches the "tb-" prefix every name made here starts with.
import { expect, type APIRequestContext } from "@playwright/test";

export const appUrl = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

/** A name unique to this run and test, so the test finds its own item among what others add. */
export function uniqueName(label: string): string {
  return `tb-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${appUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

export async function readCount(request: APIRequestContext): Promise<number> {
  const res = await request.get(`${appUrl}/api/items/count`);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(typeof body.count).toBe("number");
  return body.count as number;
}

export async function addItem(request: APIRequestContext, name: unknown): Promise<Item> {
  const res = await request.post(`${appUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as Item;
}
