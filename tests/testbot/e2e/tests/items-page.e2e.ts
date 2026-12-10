// Recorded with the Skyramp walk helper (Skyramp v1.3.56), then split per case and strengthened.

// Import of required libraries
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { requiredEnv, serviceUrl } from "../support/services";

const pageTimeout = 15000;

// URL for test requests
const baseUrl = serviceUrl("SKYRAMP_TEST_SERVICE_URL_UI");
const email = requiredEnv("SKYRAMP_UI_USERNAME");
const loginPassword = requiredEnv("SKYRAMP_UI_PASSWORD");

test.use({
  viewport: { width: 1280, height: 900 },
});

async function signIn(page: Page, password: string) {
  await page.goto(`${baseUrl}/login`);
  await page.getByTestId("email-input").fill(email);
  await page.getByTestId("password-input").fill(password);
  await page.getByTestId("login-submit").click();
}

test.describe("items page", () => {
  test("signing in on /login shows the signed-in user on /items", async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    await signIn(page, loginPassword);
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email.trim().toLowerCase()}`);
  });
});
