// Calls to the e2e-baseline-app HTTP API shared by the backend tests, made through the Skyramp client.
import { SkyrampClient } from "@skyramp/skyramp";

export const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

export type AppResponse = {
  statusCode: number;
  responseHeaders: Record<string, string>;
  responseBody: string;
};

const client = new SkyrampClient();

export async function send(
  method: string,
  path: string,
  opts: { body?: string; headers?: Record<string, string> } = {},
): Promise<AppResponse> {
  return (await client.sendRequest({
    url: APP_URL,
    path,
    method,
    body: opts.body,
    headers: opts.headers || {},
  })) as AppResponse;
}

export function json(res: AppResponse): unknown {
  return JSON.parse(res.responseBody);
}

export function header(res: AppResponse, name: string): string | undefined {
  const key = Object.keys(res.responseHeaders || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : res.responseHeaders[key];
}

/** The "session=..." pair from a response's Set-Cookie, or undefined when it sets none. */
export function sessionCookie(res: AppResponse): string | undefined {
  const raw = header(res, "set-cookie");
  if (!raw) return undefined;
  const pair = raw.split(";")[0];
  return pair.startsWith("session=") ? pair : undefined;
}

export function formBody(fields: Record<string, string>): string {
  return new URLSearchParams(fields).toString();
}

export const FORM = { "Content-Type": "application/x-www-form-urlencoded" };
export const JSON_TYPE = { "Content-Type": "application/json" };

export function seededUser(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

/** Signs in as the seeded user and returns the session cookie pair. */
export async function signIn(): Promise<string> {
  const res = await send("POST", "/login", { body: formBody(seededUser()), headers: FORM });
  const cookie = sessionCookie(res);
  if (res.statusCode !== 303 || !cookie) throw new Error(`sign-in failed: ${res.statusCode} ${res.responseBody}`);
  return cookie;
}

export async function itemCount(): Promise<number> {
  const res = await send("GET", "/api/items/count");
  return (json(res) as { count: number }).count;
}

export type Item = { id: number; name: string; created_at: string };

export async function listItems(): Promise<Item[]> {
  return json(await send("GET", "/api/items")) as Item[];
}

export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
