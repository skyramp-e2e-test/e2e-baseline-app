// Addresses of the services under test and sign-in helpers shared by the Testbot e2e tests.
import { APIRequestContext, APIResponse, Page, expect } from "@playwright/test";

export const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
export const UI_URL = process.env.SKYRAMP_TEST_SERVICE_URL_UI || APP_URL;
export const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_LABELS || "http://localhost:3100";

/** The seeded test user's credentials, read from the run's login variables. */
export function testUser(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

/** POST /login as a form, without following the redirect. */
export function postLogin(request: APIRequestContext, form: Record<string, string>): Promise<APIResponse> {
  return request.post(`${APP_URL}/login`, { form, maxRedirects: 0 });
}

/** The value of the `session` cookie an answer sets, or undefined. */
export function sessionCookie(response: APIResponse): string | undefined {
  const set = response.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie");
  for (const h of set) {
    const m = h.value.match(/^session=([^;]*)/);
    if (m) return m[1];
  }
  return undefined;
}

/** Signs the seeded user in through the API; the request context keeps the session cookie. */
export async function signIn(request: APIRequestContext): Promise<string> {
  const res = await postLogin(request, testUser());
  expect(res.status()).toBe(303);
  const cookie = sessionCookie(res);
  expect(cookie, "sign-in sets a session cookie").toBeTruthy();
  return cookie as string;
}

/** Signs the seeded user in through the login page. */
export async function signInThroughPage(page: Page): Promise<void> {
  const { email, password } = testUser();
  await page.goto(`${UI_URL}/login`);
  await page.getByTestId("email-input").fill(email);
  await page.getByTestId("password-input").fill(password);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(/\/items$/);
}
