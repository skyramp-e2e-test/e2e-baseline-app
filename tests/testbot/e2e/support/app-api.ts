// Shared helpers for the tests that call e2e-baseline-app's HTTP API through the Skyramp client.
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import assert from "assert";

export const APP_URL: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

export type Response = Awaited<ReturnType<SkyrampClient["sendRequest"]>>;

export function json(response: Response): any {
  return JSON.parse(response.responseBody || "null");
}

export function header(response: Response, name: string): string | undefined {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

/** The seeded test user, from the run's login variables. */
export function testUser(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(email && password, "SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

/** POST /login as a form; the client does not follow the 303. */
export function postLogin(client: SkyrampClient, email: string, password: string): Promise<Response> {
  return client.sendRequest({ url: APP_URL, path: "/login", method: "POST", formParams: { email, password } });
}

/** Signs in as the seeded user and returns the session cookie value. */
export async function signIn(client: SkyrampClient): Promise<string> {
  const { email, password } = testUser();
  const response = await postLogin(client, email, password);
  assert.strictEqual(response.statusCode, 303, "sign-in status");
  const session = (response.cookies || {})["session"];
  assert.ok(session, "sign-in sets the session cookie");
  return session;
}
