// Shared by the items tests: the app's address, run-unique item names and the /api/items calls.
import type { APIRequestContext, APIResponse } from "@playwright/test";

export const appUrl = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
export const uiUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || appUrl;

export type Item = { id: number; name: string; created_at: string };

/** The items API needs no sign-in; the run's token is sent when the environment provides one. */
export function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Every item these tests create starts with "tbt-", so .skyramp/cleanup/delete-testbot-items.sh can find it. */
export function uniqueName(label: string): string {
  return `tbt-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createItem(request: APIRequestContext, body: unknown): Promise<APIResponse> {
  return request.post(`${appUrl}/api/items`, { headers: authHeaders(), data: body });
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const response = await request.get(`${appUrl}/api/items`, { headers: authHeaders() });
  if (response.status() !== 200) throw new Error(`GET /api/items answered ${response.status()}`);
  return response.json();
}

export function getCount(request: APIRequestContext): Promise<APIResponse> {
  return request.get(`${appUrl}/api/items/count`, { headers: authHeaders() });
}
