// Shared request helpers for the e2e-baseline-app and label-service API tests.
import { SkyrampClient } from "@skyramp/skyramp";
import { randomUUID } from "crypto";

export const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
export const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_LABELS || "http://localhost:3100";

export type Response = {
  statusCode: number;
  responseHeaders: Record<string, string | string[]>;
  responseBody: string;
};

export type Item = { id: number; name: string; created_at: string };

const client = new SkyrampClient();

export async function send(
  method: string,
  path: string,
  options: { body?: string; headers?: Record<string, string>; url?: string } = {},
): Promise<Response> {
  return (await client.sendRequest({
    url: options.url || APP_URL,
    path,
    method,
    body: options.body,
    headers: options.headers || {},
  })) as Response;
}

export function sendJson(method: string, path: string, data: unknown, url?: string): Promise<Response> {
  return send(method, path, {
    url,
    body: JSON.stringify(data),
    headers: { "Content-Type": "application/json" },
  });
}

export function bodyOf<T = any>(response: Response): T {
  return JSON.parse(response.responseBody) as T;
}

/** A response header by name, whatever its case; several values are joined with "\n". */
export function header(response: Response, name: string): string {
  const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  if (!key) return "";
  const value = response.responseHeaders[key];
  return Array.isArray(value) ? value.join("\n") : String(value);
}

export const unique = (prefix: string) => `${prefix}-${randomUUID()}`;

/** The seeded sign-in user, from the run's login variables. */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

export function postLogin(email: string, password: string): Promise<Response> {
  return send("POST", "/login", {
    body: new URLSearchParams({ email, password }).toString(),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
}

/** The "session=..." cookie pair from a response's Set-Cookie, or "" when it sets none. */
export function sessionCookie(response: Response): string {
  const match = header(response, "set-cookie").match(/(?:^|\n)\s*(session=[^;]*)/);
  return match ? match[1] : "";
}

export async function listItems(): Promise<Item[]> {
  const response = await send("GET", "/api/items");
  if (response.statusCode !== 200) throw new Error(`GET /api/items answered ${response.statusCode}`);
  return bodyOf<Item[]>(response);
}

export async function createItem(name: string): Promise<Item> {
  const response = await sendJson("POST", "/api/items", { name });
  if (response.statusCode !== 201) throw new Error(`POST /api/items answered ${response.statusCode}`);
  return bodyOf<Item>(response);
}

/**
 * Reads GET /api/items, then `read`, then GET /api/items again, until the two list reads agree, so a value read in
 * between belongs to that list even while other tests add items to the same app.
 */
export async function withStableList<T>(read: () => Promise<T>): Promise<{ items: Item[]; value: T }> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const before = await listItems();
    const value = await read();
    const after = await listItems();
    if (before.length === after.length) return { items: after, value };
  }
  throw new Error("GET /api/items kept changing; could not read a stable list");
}
