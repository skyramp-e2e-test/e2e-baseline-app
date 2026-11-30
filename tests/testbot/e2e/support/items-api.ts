// Shared calls to the app's items API for the Testbot tests.
import type { APIRequestContext } from "@playwright/test";

export const appUrl = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

export function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${appUrl}/api/items`, { headers: authHeaders() });
  if (res.status() !== 200) throw new Error(`GET /api/items answered ${res.status()}`);
  return (await res.json()) as Item[];
}

export async function readCount(request: APIRequestContext): Promise<number> {
  const res = await request.get(`${appUrl}/api/items/count`, { headers: authHeaders() });
  if (res.status() !== 200) throw new Error(`GET /api/items/count answered ${res.status()}`);
  return ((await res.json()) as { count: number }).count;
}
