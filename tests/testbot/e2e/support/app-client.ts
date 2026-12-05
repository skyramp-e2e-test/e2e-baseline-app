// Shared request helpers for the Testbot API tests: service addresses, auth header and sign-in.
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";

export const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
export const LABELS_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

/** The bearer header the run supplies, when it does. */
export function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN !== "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

/** The seeded user's login, read from the run's environment. */
export function seededLogin(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

/** Signs in through POST /login and returns the signed session cookie value. */
export async function signIn(client: SkyrampClient): Promise<string> {
  const { email, password } = seededLogin();
  const res = await client.sendRequest({
    url: APP_URL,
    path: "/login",
    method: "POST",
    formParams: { email, password },
    headers: authHeaders(),
  });
  const session = res.cookies?.session;
  if (res.statusCode !== 303 || !session) throw new Error(`sign-in failed: ${res.statusCode}`);
  return session;
}

/** GET /api/items/count as a number. */
export async function itemCount(client: SkyrampClient): Promise<number> {
  const res = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET", headers: authHeaders() });
  if (res.statusCode !== 200) throw new Error(`count failed: ${res.statusCode}`);
  return JSON.parse(res.responseBody).count;
}
