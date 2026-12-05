// Journey: a sign-in with a wrong password from the home page.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { UI_URL, testUser } from "../support/app-session";

test("a wrong password keeps the user on the login page with the error shown", async ({ page: rawPage }) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  const { email } = testUser();

  await test.step("1. the home page shows the user is not signed in", async () => {
    await page.goto(`${UI_URL}/`);
    await expect.soft(page.getByTestId("user-status")).toHaveText("You are not signed in.");
    await page.getByTestId("nav-login").click();
    await expect.soft(page).toHaveURL(`${UI_URL}/login`);
    await expect.soft(page.getByTestId("login-error")).toBeHidden();
  });

  await test.step("2. sign in with a wrong password", async () => {
    await page.getByTestId("email-input").fill(email);
    await page.getByTestId("password-input").fill("wrong-password");
    const response = page.waitForResponse((r) => r.url().endsWith("/login") && r.request().method() === "POST");
    await page.getByTestId("login-submit").click();
    const res = await response;
    checkRequestPayload(Object.fromEntries(new URLSearchParams(res.request().postData() || "")), { email, password: "wrong-password" });
    await expect(page).toHaveURL(`${UI_URL}/login?error=1`);
    await expect(page.getByTestId("login-error")).toBeVisible();
    await expect(page.getByTestId("login-error")).toHaveText("Invalid email or password.");
  });

  await test.step("outcome: not signed in", async () => {
    const me = await page.request.get(`${UI_URL}/api/me`);
    expect(me.status()).toBe(401);
  });
});
