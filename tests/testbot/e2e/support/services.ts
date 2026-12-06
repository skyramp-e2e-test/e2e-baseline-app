// Addresses and small request helpers shared by the API tests of the app and the label service.
import { SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";

export const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
export const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_LABELS || "http://localhost:3100";

// The seeded account the app's setup creates (README: test@example.com / password123).
export const SEEDED_EMAIL = "test@example.com";
export const SEEDED_PASSWORD = "password123";

/** Headers carrying the run's bearer token, when the environment gives one. */
export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (process.env.SKYRAMP_TEST_TOKEN) headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  return headers;
}

/** The parsed JSON body of a Skyramp response. */
export function json(response: { responseBody: string }): any {
  return JSON.parse(response.responseBody);
}

/** Reads a response header whatever its case. */
export function header(response: { responseHeaders: Record<string, string> }, name: string): string | undefined {
  const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? response.responseHeaders[key] : undefined;
}

/** Signs in through POST /login with the form the login page sends; returns the login response and its session cookie. */
export async function signIn(email = SEEDED_EMAIL, password = SEEDED_PASSWORD) {
  const client = new SkyrampClient();
  const response = await client.sendRequest({
    url: APP_URL,
    path: "/login",
    method: "POST",
    body: `email=${encodeURIComponent(email)}&password=${encodeURIComponent(password)}`,
    headers: authHeaders({ "Content-Type": "application/x-www-form-urlencoded" }),
  });
  const session = (response.cookies || {})["session"] as string | undefined;
  return { response, session };
}

/** GET /api/items through the app, asserted 200; returns the list. */
export async function listItems(): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const client = new SkyrampClient();
  const response = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET", headers: authHeaders() });
  assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
  return json(response);
}
