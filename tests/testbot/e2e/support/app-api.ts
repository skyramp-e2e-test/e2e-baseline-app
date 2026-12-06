// Shared request helpers for the e2e-baseline-app and label-service API tests.
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import { randomUUID } from "crypto";

export const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
export const LABELS_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

// The user the app seeds at startup (src/db.js seedTestUser); its login comes from the run's environment.
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to the seeded user's login");
  return { email, password };
}

export interface ApiResponse {
  statusCode: number;
  responseBody: string;
  responseHeaders: Record<string, string>;
}

export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

const client = new SkyrampClient();

export async function send(opts: {
  path: string;
  method: string;
  url?: string;
  body?: string;
  headers?: Record<string, string>;
}): Promise<ApiResponse> {
  return (await client.sendRequest({
    url: opts.url ?? APP_URL,
    path: opts.path,
    method: opts.method,
    body: opts.body,
    headers: authHeaders(opts.headers),
  })) as ApiResponse;
}

export const json = (r: ApiResponse) => JSON.parse(r.responseBody);

export function header(r: ApiResponse, name: string): string | undefined {
  const key = Object.keys(r.responseHeaders || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : r.responseHeaders[key];
}

export const uniqueName = (prefix: string) => `${prefix}-${randomUUID()}`;

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

export async function listItems(): Promise<Item[]> {
  const r = await send({ path: "/api/items", method: "GET" });
  if (r.statusCode !== 200) throw new Error(`GET /api/items answered ${r.statusCode}: ${r.responseBody}`);
  return json(r);
}

export async function createItem(name: string): Promise<ApiResponse> {
  return send({
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: { "Content-Type": "application/json" },
  });
}

/** Signs in through POST /login and returns the "session=..." cookie pair it set. */
export async function signIn(
  email = credentials().email,
  password = credentials().password,
): Promise<ApiResponse & { cookie?: string }> {
  const r = await send({
    path: "/login",
    method: "POST",
    body: new URLSearchParams({ email, password }).toString(),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  const setCookie = header(r, "Set-Cookie");
  const cookie = setCookie?.match(/(?:^|,\s*)(session=[^;]*)/)?.[1];
  return { ...r, cookie };
}
