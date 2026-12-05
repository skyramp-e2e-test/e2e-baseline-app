// Recorded with the Skyramp walk helper, then fitted to the page objects in ../support/pages.
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { APP_URL, credentials } from "../support/app-client";
import { ItemsPage, LoginPage, NavBar } from "../support/pages";

test.use({ viewport: { width: 1280, height: 900 } });

test("a mistyped password shows the error, then the right one signs in", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  const nav = new NavBar(page);
  const login = new LoginPage(page);
  const items = new ItemsPage(page);

  await test.step("open the login page from the nav", async () => {
    await page.goto(`${APP_URL}/`);
    await nav.loginLink().click();
    await expect.soft(page).toHaveURL(`${APP_URL}/login`);
    await expect.soft(login.heading()).toBeVisible();
    await expect.soft(login.error()).toBeHidden();
  });

  await test.step("sign in with a wrong password", async () => {
    await login.signIn(email, "wrong-password");
    await expect.soft(page).toHaveURL(`${APP_URL}/login?error=1`);
    await expect.soft(login.error()).toBeVisible();
    await expect.soft(login.error()).toHaveText("Invalid email or password.");
  });

  await test.step("sign in with the right password", async () => {
    await login.signIn(email, password);
    await expect(page).toHaveURL(`${APP_URL}/items`);
    await expect(items.userStatus()).toHaveText(`Signed in as ${email.toLowerCase()}`);
  });
});
