// Shared by the API tests that need a signed-in session on the app.
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";

export const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

/** The seeded test user, read from the run's login variables. */
export function testUser(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

/** Signs in through POST /login and returns the session cookie value the app set. */
export async function signIn(client: SkyrampClient, email: string, password: string): Promise<string> {
  const res = await client.sendRequest({
    url: APP_URL,
    path: "/login",
    method: "POST",
    formParams: { email, password },
  });
  if (res.statusCode !== 303 || !res.cookies?.session) {
    throw new Error(`sign-in failed: ${res.statusCode} ${JSON.stringify(res.responseHeaders)}`);
  }
  return res.cookies.session;
}
