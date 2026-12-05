// Requests to e2e-baseline-app and the e2e-repo-3 label service, through the Skyramp client.
import { SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { randomUUID } from "crypto";

export const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
export const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_LABELS || "http://localhost:3100";

export interface Reply {
  status: number;
  headers: Record<string, unknown>;
  text: string;
  json: any;
}

export function uniqueName(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (process.env.SKYRAMP_TEST_TOKEN) headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  return headers;
}

export async function send(
  client: SkyrampClient,
  opts: { url?: string; path: string; method: string; body?: string; headers?: Record<string, string> },
): Promise<Reply> {
  const r: any = await client.sendRequest({
    url: opts.url ?? APP_URL,
    path: opts.path,
    method: opts.method,
    body: opts.body,
    headers: authHeaders(opts.headers),
  });
  const text = typeof r.responseBody === "string" ? r.responseBody : JSON.stringify(r.responseBody ?? "");
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { status: r.statusCode, headers: r.responseHeaders ?? {}, text, json };
}

/** A response header by name, case-insensitive; multiple values joined with "\n". */
export function header(reply: Reply, name: string): string {
  for (const [k, v] of Object.entries(reply.headers)) {
    if (k.toLowerCase() === name.toLowerCase()) return Array.isArray(v) ? v.join("\n") : String(v);
  }
  return "";
}

export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

export function loginBody(email: string, password: string): string {
  return new URLSearchParams({ email, password }).toString();
}

/** Signs in with POST /login (no redirect follow) and returns the reply and its session cookie value. */
export async function signIn(client: SkyrampClient, email: string, password: string): Promise<{ reply: Reply; session: string }> {
  const reply = await send(client, {
    path: "/login",
    method: "POST",
    body: loginBody(email, password),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  const m = /(?:^|\n|,\s*)session=([^;]*)/.exec(header(reply, "set-cookie"));
  return { reply, session: m ? m[1] : "" };
}

export async function listItems(client: SkyrampClient): Promise<any[]> {
  const r = await send(client, { path: "/api/items", method: "GET" });
  assert.strictEqual(r.status, 200, "GET /api/items status");
  assert.ok(Array.isArray(r.json), "GET /api/items returns an array");
  return r.json;
}

export async function createItem(client: SkyrampClient, name: string): Promise<Reply> {
  return send(client, {
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Other test files may add items while this one reads. Runs `read` until the items list has the same length
 * before and after it (no write by anyone else in between), up to a few tries, and returns that window.
 */
export async function quietWindow<T>(client: SkyrampClient, read: () => Promise<T>): Promise<{ before: any[]; value: T; after: any[] }> {
  let w: { before: any[]; value: T; after: any[] } | undefined;
  for (let i = 0; i < 8; i++) {
    const before = await listItems(client);
    const value = await read();
    const after = await listItems(client);
    w = { before, value, after };
    if (before.length === after.length) break;
  }
  return w!;
}
