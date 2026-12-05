// Shared request helpers for the Skyramp API tests in ../tests.
import { randomUUID } from "crypto";
import { SkyrampClient } from "@skyramp/skyramp";

export const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
export const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_LABELS || "http://localhost:3100";

export type SkyrampResponse = {
  statusCode: number;
  responseHeaders: Record<string, string>;
  responseBody: string;
};

export function newClient(): SkyrampClient {
  return new SkyrampClient();
}

/** A value unique to this run, for names the tests create. */
export function unique(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

/** A response header, whatever its case. */
export function header(resp: SkyrampResponse, name: string): string {
  const key = Object.keys(resp.responseHeaders || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? String(resp.responseHeaders[key]) : "";
}

export function body(resp: SkyrampResponse): any {
  return JSON.parse(resp.responseBody);
}

export async function send(
  client: SkyrampClient,
  method: string,
  path: string,
  opts: { body?: unknown; raw?: string; headers?: Record<string, string>; url?: string } = {},
): Promise<SkyrampResponse> {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  let payload: string | undefined = opts.raw;
  if (opts.body !== undefined) {
    payload = JSON.stringify(opts.body);
    headers["Content-Type"] = "application/json";
  }
  return (await client.sendRequest({
    url: opts.url || APP_URL,
    path,
    method,
    ...(payload !== undefined ? { body: payload } : {}),
    headers,
  })) as SkyrampResponse;
}

export async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const resp = await send(client, "GET", "/api/items");
  if (resp.statusCode !== 200) throw new Error(`GET /api/items answered ${resp.statusCode}`);
  return body(resp);
}

export async function createItem(client: SkyrampClient, name: string): Promise<SkyrampResponse> {
  return send(client, "POST", "/api/items", { body: { name } });
}

/** The seeded user's sign-in, from the run's login variables. */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

/** POST /login as a form, without following the redirect. */
export async function postLogin(client: SkyrampClient, form: Record<string, string>): Promise<SkyrampResponse> {
  return send(client, "POST", "/login", {
    raw: new URLSearchParams(form).toString(),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
}

/** The `session=...` pair from a response's Set-Cookie, or "" when none is set. */
export function sessionCookie(resp: SkyrampResponse): string {
  const match = header(resp, "set-cookie").match(/session=[^;]*/);
  return match ? match[0] : "";
}
