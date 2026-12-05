// Shared helpers for the e2e-baseline-app and labels-service API tests.
import { randomUUID } from "crypto";
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import { Client } from "pg";

export const APP_URL: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
export const LABELS_URL: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");
// The compose database (docker-compose.yml); the app reads the same DATABASE_URL.
const DATABASE_URL = process.env.DATABASE_URL || "postgres://app:app@localhost:5432/app";

// Every item these tests create starts with this, so their cleanup can find them.
export const ITEM_PREFIX = "tb-e2e-";

export function uniqueName(label: string): string {
  return `${ITEM_PREFIX}${label}-${randomUUID()}`;
}

export interface ApiResponse {
  statusCode: number;
  responseBody: string;
  responseHeaders: Record<string, string>;
}

const client = new SkyrampClient();

export async function send(
  url: string,
  method: string,
  path: string,
  options: { body?: unknown; form?: Record<string, string>; cookie?: string } = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = {};
  let body: string | undefined;
  if (options.form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(options.form).toString();
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  if (options.cookie) headers["Cookie"] = options.cookie;
  return (await client.sendRequest({ url, path, method, body, headers })) as ApiResponse;
}

export function json(response: ApiResponse): unknown {
  return JSON.parse(response.responseBody);
}

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

export async function listItems(): Promise<Item[]> {
  const response = await send(APP_URL, "GET", "/api/items");
  if (response.statusCode !== 200) throw new Error(`GET /api/items answered ${response.statusCode}`);
  return json(response) as Item[];
}

export async function countItems(): Promise<{ statusCode: number; body: unknown }> {
  const response = await send(APP_URL, "GET", "/api/items/count");
  return { statusCode: response.statusCode, body: json(response) };
}

export async function createItem(name: string): Promise<Item> {
  const response = await send(APP_URL, "POST", "/api/items", { body: { name } });
  if (response.statusCode !== 201) throw new Error(`POST /api/items answered ${response.statusCode}`);
  return json(response) as Item;
}

// The app has no route to delete items, so these go to the database directly.
async function withDb<T>(run: (db: Client) => Promise<T>): Promise<T> {
  const db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    return await run(db);
  } finally {
    await db.end();
  }
}

export async function deleteTestItems(): Promise<void> {
  await withDb((db) => db.query("DELETE FROM items WHERE name LIKE $1", [`${ITEM_PREFIX}%`]));
}

export async function truncateItems(): Promise<void> {
  await withDb((db) => db.query("TRUNCATE items RESTART IDENTITY"));
}

// Signs in as the seeded user and returns the session cookie ("session=...").
export async function signIn(): Promise<string> {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  const response = await send(APP_URL, "POST", "/login", { form: { email, password } });
  const setCookie = response.responseHeaders["Set-Cookie"] || "";
  const match = /session=[^;]+/.exec(setCookie);
  if (response.statusCode !== 303 || !match) throw new Error(`sign-in failed: ${response.statusCode}`);
  return match[0];
}
