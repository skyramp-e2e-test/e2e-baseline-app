// Recorded with the Skyramp walk helper (add item, blank item, failed sign-in, home status), then strengthened.
// The app has no route that deletes an item, so the item the add test makes stays; it is named "testbot-ui-item-…".
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage, uniqueSuffix } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { serviceUrl, testUser } from "../support/app-api";

const pageTimeout = 15000;
const baseUrl = serviceUrl("SKYRAMP_TEST_SERVICE_URL_UI");

test.use({ viewport: { width: 1280, height: 900 } });

async function signInThroughForm(page: Page, password?: string): Promise<void> {
  const user = testUser();
  await page.goto(`${baseUrl}/login`);
  await page.getByTestId("email-input").fill(user.email);
  await page.getByTestId("password-input").fill(password ?? user.password);
  await page.getByTestId("login-submit").click();
}

test("adding an item through the form lists it without a reload and clears the input", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueSuffix("testbot-ui-item");
  const expectedPayload1 = { name };

  await signInThroughForm(page);
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByTestId("user-status")).toHaveText("Signed in as test@example.com");

  await page.getByTestId("item-name-input").fill(name);
  const responsePromise0 = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  await page.getByTestId("add-item-submit").click();
  const response0 = await responsePromise0;
  checkRequestPayload(response0.request().postDataJSON(), expectedPayload1);
  expect(response0.status()).toBe(201);

  await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText(name);
  await expect(page.getByTestId("item-name-input")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();
  await expect(page).toHaveURL(`${baseUrl}/items`);
});

test("the home page shows whether the user is signed in", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);

  await page.goto(`${baseUrl}/`);
  await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");

  await signInThroughForm(page);
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await page.goto(`${baseUrl}/`);
  await expect(page.getByTestId("user-status")).toHaveText("Signed in as test@example.com");
});
