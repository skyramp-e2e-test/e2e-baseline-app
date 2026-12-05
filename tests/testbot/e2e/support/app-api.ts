// Calls to e2e-baseline-app's JSON API shared by the Testbot tests, through the Skyramp client.
import { SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

export const APP_URL: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

export const client = new SkyrampClient();

export const JSON_HEADERS = { "Content-Type": "application/json" };

export type Item = { id: number; name: string; created_at: string };

export function body(response: { responseBody?: string }): any {
  return JSON.parse(response.responseBody ?? "");
}

/** A name no other run uses, so a test finds its own items by the name it sent. */
export function uniqueName(prefix: string): string {
  return uniqueSuffix(`${prefix}-`) + Math.random().toString(36).slice(2, 6);
}

export async function getCount(): Promise<{ status: number; count: any }> {
  const r = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
  return { status: r.statusCode, count: body(r).count };
}

export async function listItems(): Promise<{ status: number; items: Item[] }> {
  const r = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
  return { status: r.statusCode, items: body(r) };
}

export async function createItem(name: unknown): Promise<{ status: number; body: any }> {
  const r = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ name }),
  });
  return { status: r.statusCode, body: body(r) };
}
