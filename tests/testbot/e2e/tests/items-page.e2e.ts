// The items page: adding an item, the refusal of a blank name, and the sign-in status.
import { test, checkRequestPayload, expect, getBaseUrl, uniqueSuffix, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const pageTimeout = 15000;

const baseUrl: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", "http://localhost:3000");

test.use({
  viewport: { width: 1280, height: 900 },
});

function itemsPage(page: Page) {
  return {
    userStatus: page.getByTestId("user-status"),
    nameInput: page.getByTestId("item-name-input"),
    submit: page.getByTestId("add-item-submit"),
    error: page.getByTestId("item-error"),
    items: page.getByTestId("items-list").getByTestId("item"),
  };
}

function waitForItemPost(page: Page) {
  return page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
}

async function openItemsPage(page: Page) {
  const listLoaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${baseUrl}/items`);
  await listLoaded;
}

test("typing a name and clicking Add item adds it to the list", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const items = itemsPage(page);
  const name = uniqueSuffix("ui-item");
  const expectedPayload1 = { name };

  await openItemsPage(page);
  await expect(items.items.filter({ hasText: name })).toHaveCount(0);

  await items.nameInput.fill(name);
  const responsePromise0 = waitForItemPost(page);
  await items.submit.click();
  const response0 = await responsePromise0;
  checkRequestPayload(response0.request().postDataJSON(), expectedPayload1);
  expect(response0.status()).toBe(201);

  await expect(items.items.filter({ hasText: name })).toHaveText([name]);
  await expect(items.nameInput).toHaveValue("");
  await expect(items.error).toBeHidden();
});

test("submitting a blank name shows the refusal and adds nothing", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const items = itemsPage(page);
  const expectedPayload2 = { name: "   " };

  await openItemsPage(page);
  const countBefore = await items.items.count();

  await items.nameInput.fill("   ");
  const responsePromise1 = waitForItemPost(page);
  await items.submit.click();
  const response1 = await responsePromise1;
  checkRequestPayload(response1.request().postDataJSON(), expectedPayload2);
  expect(response1.status()).toBe(400);

  await expect(items.error).toBeVisible();
  await expect(items.error).toHaveText("name is required");
  await expect(items.items).toHaveCount(countBefore);
});

test("the items page shows who is signed in", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const items = itemsPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME;
  const loginPassword = process.env.SKYRAMP_UI_PASSWORD;
  if (email === undefined || loginPassword === undefined) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in through /login");
  }

  await page.goto(`${baseUrl}/items`);
  await expect(items.userStatus).toHaveText("You are not signed in.");

  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(loginPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(`${baseUrl}/items`);
  await expect(items.userStatus).toHaveText("Signed in as test@example.com");
});
