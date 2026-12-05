// Shared helpers for the API tests of e2e-baseline-app and the labels service.
import { SkyrampClient } from "@skyramp/skyramp";

export const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_E2E_BASELINE_APP || "http://localhost:3000";
export const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_LABELS || "http://localhost:3100";
export const UI_URL = process.env.SKYRAMP_TEST_SERVICE_URL_UI || APP_URL;

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set: the seeded user's login comes from the environment`);
  return value;
}

/** The seeded user the app's setup creates; its login comes from the run's environment. */
export const SEEDED_EMAIL = requiredEnv("SKYRAMP_UI_USERNAME");
export const SEEDED_PASSWORD = requiredEnv("SKYRAMP_UI_PASSWORD");

export interface ApiResponse {
  status: number;
  headers: Record<string, string>;
  text: string;
  json: any;
}

/** Bearer token from the run's environment, when it has one. */
export function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN) headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  return headers;
}

/** Sends one request with the Skyramp client; redirects are not followed. */
export async function send(
  method: string,
  path: string,
  opts: { url?: string; body?: unknown; form?: Record<string, string>; headers?: Record<string, string> } = {},
): Promise<ApiResponse> {
  const client = new SkyrampClient();
  const headers: Record<string, string> = { ...authHeaders(), ...(opts.headers || {}) };
  let body: string | undefined;
  if (opts.form) {
    body = new URLSearchParams(opts.form).toString();
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  } else if (opts.body !== undefined) {
    body = JSON.stringify(opts.body);
    headers["Content-Type"] = "application/json";
  }
  const res: any = await client.sendRequest({ url: opts.url || APP_URL, path, method, body, headers });
  const lower: Record<string, string> = {};
  for (const [k, v] of Object.entries(res.responseHeaders || {})) lower[k.toLowerCase()] = String(v);
  const text = res.responseBody == null ? "" : String(res.responseBody);
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { status: res.statusCode, headers: lower, text, json };
}

/** Signs in as the seeded user and returns the "session=..." cookie pair. */
export async function signIn(email = SEEDED_EMAIL, password = SEEDED_PASSWORD): Promise<string> {
  const res = await send("POST", "/login", { form: { email, password } });
  const match = /(?:^|,\s*)(session=[^;]+)/.exec(res.headers["set-cookie"] || "");
  if (res.status !== 303 || !match) throw new Error(`sign-in failed: ${res.status} ${res.headers["set-cookie"]}`);
  return match[1];
}

export async function itemCount(): Promise<number> {
  const res = await send("GET", "/api/items/count");
  if (res.status !== 200) throw new Error(`count failed: ${res.status}`);
  return res.json.count;
}

export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
