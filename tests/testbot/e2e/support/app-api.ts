// Shared helpers for the Testbot API and browser tests of e2e-baseline-app and the label service.
import { SkyrampClient } from "@skyramp/skyramp";

export const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
export const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_LABELS || "http://localhost:3100";

export const JSON_HEADERS = { "Content-Type": "application/json" };
export const FORM_HEADERS = { "Content-Type": "application/x-www-form-urlencoded" };

/** The signed-in test account: the seeded user, from the run's login variables. */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

/** A name unique to this run, so parallel and repeated runs do not collide. */
export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function header(response: any, name: string): string | undefined {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

export function body(response: any): any {
  return JSON.parse(response.responseBody);
}

/** The "session=..." pair of a Set-Cookie header, or undefined. */
export function sessionCookie(response: any): string | undefined {
  const setCookie = header(response, "Set-Cookie");
  const match = setCookie && /(?:^|,\s*)(session=[^;]*)/.exec(setCookie);
  return match ? match[1] : undefined;
}

/** POST /login with the form fields; the 303 response, redirects not followed. */
export async function postLogin(client: SkyrampClient, email: string, password: string): Promise<any> {
  return client.sendRequest({
    url: APP_URL,
    path: "/login",
    method: "POST",
    body: new URLSearchParams({ email, password }).toString(),
    headers: FORM_HEADERS,
  });
}

export async function itemCount(client: SkyrampClient): Promise<number> {
  const response = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
  if (response.statusCode !== 200) throw new Error(`GET /api/items/count answered ${response.statusCode}`);
  return body(response).count;
}

export async function createItem(client: SkyrampClient, name: string): Promise<any> {
  const response = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: JSON_HEADERS,
  });
  if (response.statusCode !== 201) throw new Error(`POST /api/items answered ${response.statusCode}: ${response.responseBody}`);
  return body(response);
}
