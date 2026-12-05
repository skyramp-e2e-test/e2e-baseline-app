// Shared helpers for the Testbot API and browser tests of e2e-baseline-app and the e2e-repo-3 label service.
import { randomUUID } from "crypto";
import { Client } from "pg";
const { SkyrampClient, getBaseUrl } = require("@skyramp/skyramp");

export const APP_URL: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
export const LABELS_URL: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");
export const DATABASE_URL = process.env.DATABASE_URL || "postgres://app:app@localhost:5432/app";

// Every item a test creates starts with this prefix, so a cleanup can find what a stopped run left behind.
export const ITEM_PREFIX = "tb-";

export function uniqueName(label: string): string {
  return `${ITEM_PREFIX}${label}-${randomUUID()}`;
}

/** The seeded user's sign-in, read from the run's login variables. */
export function credentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { username, password };
}

export interface ApiResponse {
  status: number;
  headers: Record<string, string>;
  text: string;
  json: any;
}

const client = new SkyrampClient();

/** Sends one request through the Skyramp client and parses its JSON body when it has one. */
export async function send(opts: {
  url?: string;
  path: string;
  method: string;
  body?: string;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  formParams?: Record<string, string>;
}): Promise<ApiResponse> {
  const res = await client.sendRequest({ url: APP_URL, headers: {}, ...opts });
  const text: string = res.responseBody ?? "";
  let json: any;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(res.responseHeaders ?? {})) headers[k.toLowerCase()] = String(v);
  return { status: res.statusCode, headers, text, json };
}

export async function createItem(name: string): Promise<ApiResponse> {
  return send({
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: { "Content-Type": "application/json" },
  });
}

export async function listItems(): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const res = await send({ path: "/api/items", method: "GET" });
  if (res.status !== 200) throw new Error(`GET /api/items answered ${res.status}: ${res.text}`);
  return res.json;
}

export async function itemsCount(): Promise<ApiResponse> {
  return send({ path: "/api/items/count", method: "GET" });
}

async function withDb<T>(fn: (db: Client) => Promise<T>): Promise<T> {
  const db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

/** The app has no delete route for items, so tests remove what they made straight from its database. */
export async function deleteItemsNamed(names: string[]): Promise<void> {
  if (names.length === 0) return;
  await withDb((db) => db.query("DELETE FROM items WHERE name = ANY($1::text[])", [names]));
}

export async function truncateItems(): Promise<void> {
  await withDb((db) => db.query("TRUNCATE items RESTART IDENTITY"));
}

/** Signs in through POST /login without following the redirect, and returns the answer and the session cookie. */
export async function signIn(email: string, password: string): Promise<{ res: Response; session: string | null }> {
  const res = await fetch(`${APP_URL}/login`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ email, password }).toString(),
  });
  const setCookie = res.headers.get("set-cookie") || "";
  const m = /(?:^|,\s*)session=([^;]*)/.exec(setCookie);
  return { res, session: m && m[1] ? m[1] : null };
}
