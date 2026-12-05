// Shared by the API tests in this folder: where the app is, and how to sign in as the seeded user.
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";

export const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

/** Headers every request sends: the run's bearer token when one is set. */
export function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN) {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

/** Parses a Skyramp response body as JSON. */
export function json(response: { responseBody?: string }): any {
  return JSON.parse(response.responseBody ?? "");
}

/** The seeded user's sign-in, read from the run's login variables. */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to the seeded user's sign-in");
  }
  return { email, password };
}

/** Signs in as the user the app seeds on start and returns the raw session cookie value. */
export async function signIn(client: SkyrampClient): Promise<string> {
  const loginResponse = await client.sendRequest({
    url: APP_URL,
    path: "/login",
    method: "POST",
    headers: authHeaders(),
    formParams: credentials(),
  });
  if (loginResponse.statusCode !== 303 || !loginResponse.cookies?.session) {
    throw new Error(`sign-in failed: ${loginResponse.statusCode} ${JSON.stringify(loginResponse.responseHeaders)}`);
  }
  return loginResponse.cookies.session;
}
