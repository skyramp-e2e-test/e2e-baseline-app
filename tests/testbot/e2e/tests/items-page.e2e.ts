// Browser test of the sign-in status the home page shows. Recorded with the Skyramp walk helper and strengthened.
// Signs in with the seeded user from the run's login variables.
import { test, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const pageTimeout = 15000;

const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", "http://localhost:3000");

test.use({
  viewport: { width: 1280, height: 900 },
});

function credentials() {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in as the seeded user");
  }
  return { username, password };
}

async function signIn(page: any) {
  const { username, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByTestId("email-input").fill(username);
  await page.getByTestId("password-input").fill(password);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  return username;
}

test.beforeEach(({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test("home page shows signed-out status, then the signed-in user after sign-in", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await page.goto(`${baseUrl}/`);
  await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");

  const username = await signIn(page);
  await page.goto(`${baseUrl}/`);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username.toLowerCase()}`);
});
