// Browser behaviour of sign-in on e2e-baseline-app: status on the home page, the login error, signing in.
// Started from Skyramp walk recordings of each case.
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { seededUser } from "../support/app-api";

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || "http://localhost:3000";

test.describe("sign-in pages", () => {
  test("a signed-out visitor sees the not-signed-in status", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await page.goto(`${baseUrl}/`);
    await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  });

  test("the login page shows an error after a wrong password", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const user = seededUser();
    await page.goto(`${baseUrl}/login`);
    await expect(page.getByTestId("login-error")).toBeHidden();
    await page.getByTestId("email-input").fill(user.email);
    await page.getByTestId("password-input").fill(`${user.password}-wrong`);
    await page.getByTestId("login-submit").click();
    await expect(page).toHaveURL(`${baseUrl}/login?error=1`);
    await expect(page.getByTestId("login-error")).toBeVisible();
    await expect(page.getByTestId("login-error")).toHaveText("Invalid email or password.");
  });

  test("signing in lands on Items and both pages show who is signed in", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const user = seededUser();
    await page.goto(`${baseUrl}/login`);
    await page.getByTestId("email-input").fill(user.email);
    await page.getByTestId("password-input").fill(user.password);
    await page.getByTestId("login-submit").click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${user.email}`);
    await page.getByTestId("nav-home").click();
    await expect(page).toHaveURL(`${baseUrl}/`);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${user.email}`);
  });
});

test("journey: sign in and see who is signed in", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const user = seededUser();

  await test.step("1. home page signed out shows not-signed-in status", async () => {
    await page.goto(`${baseUrl}/`);
    await expect.soft(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  });

  await test.step("2. wrong password on the login page shows the error", async () => {
    await page.getByTestId("nav-login").click();
    await expect.soft(page).toHaveURL(`${baseUrl}/login`);
    await page.getByTestId("email-input").fill(user.email);
    await page.getByTestId("password-input").fill(`${user.password}-wrong`);
    await page.getByTestId("login-submit").click();
    await expect.soft(page).toHaveURL(`${baseUrl}/login?error=1`);
    await expect.soft(page.getByTestId("login-error")).toBeVisible();
    await expect.soft(page.getByTestId("login-error")).toHaveText("Invalid email or password.");
  });

  await test.step("3. right credentials land on Items signed in", async () => {
    await page.getByTestId("email-input").fill(user.email);
    await page.getByTestId("password-input").fill(user.password);
    await page.getByTestId("login-submit").click();
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${user.email}`);
  });

  await test.step("4. home page shows who is signed in", async () => {
    await page.getByTestId("nav-home").click();
    await expect.soft(page).toHaveURL(`${baseUrl}/`);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${user.email}`);
  });
});
