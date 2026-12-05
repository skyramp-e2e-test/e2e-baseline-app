// Requests to e2e-baseline-app and the labels service, shared by the API tests.
import { SkyrampClient } from "@skyramp/skyramp";
import { randomUUID } from "crypto";

export const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
export const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_LABELS || "http://localhost:3100";

export type Item = { id: number; name: string; created_at: string };

export const client = new SkyrampClient();

export function unique(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

export function parseBody(response: { responseBody?: string }): any {
  return JSON.parse(response.responseBody ?? "");
}

export function header(response: { responseHeaders?: Record<string, string> }, name: string): string | undefined {
  const headers = response.responseHeaders ?? {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

/** The seeded test user's sign-in, from the run's login variables. */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

export async function postLogin(email: string, password: string) {
  return client.sendRequest({
    url: APP_URL,
    path: "/login",
    method: "POST",
    body: new URLSearchParams({ email, password }).toString(),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
}

/** Signs in and returns the session cookie as "session=<value>". */
export async function signIn(): Promise<string> {
  const { email, password } = credentials();
  const response = await postLogin(email, password);
  const match = /(?:^|,\s*)(session=[^;]+)/.exec(header(response, "Set-Cookie") ?? "");
  if (response.statusCode !== 303 || !match) throw new Error(`sign-in failed: ${response.statusCode}`);
  return match[1];
}

export async function listItems(): Promise<Item[]> {
  const response = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
  if (response.statusCode !== 200) throw new Error(`GET /api/items answered ${response.statusCode}`);
  return parseBody(response);
}

export async function getItemsCount(): Promise<number> {
  const response = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
  if (response.statusCode !== 200) throw new Error(`GET /api/items/count answered ${response.statusCode}`);
  return parseBody(response).count;
}

export async function postItem(body: unknown) {
  return client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}
