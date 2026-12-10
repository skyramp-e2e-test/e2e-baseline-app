// Shared helpers for the Testbot API and browser tests of e2e-baseline-app and its labels service.
import { SkyrampClient } from "@skyramp/skyramp";

/** The address of a service under test, read only from its variable; stops with an error naming it when unset. */
export function serviceUrl(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: point it at the service these tests check`);
  return value.replace(/\/+$/, "");
}

/** A response body parsed as JSON. */
export function bodyJson(response: { responseBody?: string }): any {
  return JSON.parse(response.responseBody ?? "");
}

/** The seeded test user's sign-in, read from the run's login variables. */
export function testUser(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to the seeded test user");
  return { email, password };
}

/** The "name=value" part of a Set-Cookie header for the session cookie, or undefined when none was set. */
export function sessionCookie(response: { responseHeaders?: { [name: string]: string } }): string | undefined {
  const header = Object.entries(response.responseHeaders ?? {}).find(([k]) => k.toLowerCase() === "set-cookie")?.[1];
  if (!header) return undefined;
  const match = header.match(/(?:^|,\s*)(session=[^;]*)/);
  return match ? match[1] : undefined;
}

/** Signs the test user in through POST /login and returns the session cookie ("session=…") it sets. */
export async function signIn(client: SkyrampClient, appUrl: string, email?: string, password?: string): Promise<string> {
  const user = testUser();
  const response = await client.sendRequest({
    url: appUrl,
    path: "/login",
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    formParams: { email: email ?? user.email, password: password ?? user.password },
  });
  const cookie = sessionCookie(response);
  if (response.statusCode !== 303 || !cookie) {
    throw new Error(`sign-in failed: ${response.statusCode} ${JSON.stringify(response.responseHeaders)}`);
  }
  return cookie;
}

/** The app's current item count from GET /api/items/count. */
export async function itemCount(client: SkyrampClient, appUrl: string): Promise<number> {
  const response = await client.sendRequest({ url: appUrl, path: "/api/items/count", method: "GET" });
  if (response.statusCode !== 200) throw new Error(`GET /api/items/count answered ${response.statusCode}`);
  return bodyJson(response).count;
}
