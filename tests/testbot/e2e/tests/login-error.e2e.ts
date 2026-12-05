// Recorded with the Skyramp walk helper (login-error.spec.ts) and fitted to this package: a wrong password.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { UI_URL, credentials } from "../support/app-api";

test("a wrong password keeps the user signed out and shows the login error", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email } = credentials();

  await test.step("1. submit the login form with a wrong password", async () => {
    await page.goto(`${UI_URL}/login`);
    await page.getByTestId("email-input").fill(email);
    await page.getByTestId("password-input").fill("wrong-password");
    const requestPromise = page.waitForRequest((r) => r.url().endsWith("/login") && r.method() === "POST");
    await page.getByTestId("login-submit").click();
    const request = await requestPromise;
    checkRequestPayload(Object.fromEntries(new URLSearchParams(request.postData() || "")), { email, password: "wrong-password" });
    await expect.soft(page).toHaveURL(`${UI_URL}/login?error=1`);
  });

  await test.step("2. the login error is shown and the user is not signed in", async () => {
    await expect.soft(page.getByTestId("login-error")).toBeVisible();
    await expect.soft(page.getByTestId("login-error")).toHaveText("Invalid email or password.");
    await page.goto(`${UI_URL}/`);
    await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  });
});
