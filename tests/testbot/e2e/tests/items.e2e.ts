// Browser behaviour of the Items page of e2e-baseline-app: adding an item and the server's error.
// Started from Skyramp walk recordings of each case. The app has no delete route, so added items stay.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { seededUser, uniqueName } from "../support/app-api";

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || "http://localhost:3000";

async function submitItem(page: Page, name: string) {
  await page.getByTestId("item-name-input").fill(name);
  const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  await page.getByTestId("add-item-submit").click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  return response;
}

async function openItems(page: Page) {
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${baseUrl}/items`);
  await loaded;
}

test.describe("Items page", () => {
  test("adding an item lists it and clears the input", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName("ui-item");
    await openItems(page);
    const response = await submitItem(page, name);
    expect(response.status()).toBe(201);
    await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText(name);
    await expect(page.getByTestId("item-name-input")).toHaveValue("");
    await expect(page.getByTestId("item-error")).toBeHidden();
  });

  test("a whitespace-only name shows the server error and leaves the list unchanged", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await openItems(page);
    const items = page.getByTestId("items-list").getByTestId("item");
    const before = await items.count();
    const response = await submitItem(page, "   ");
    expect(response.status()).toBe(400);
    await expect(page.getByTestId("item-error")).toBeVisible();
    await expect(page.getByTestId("item-error")).toHaveText("name is required");
    await expect(items).toHaveCount(before);
  });
});

test("journey: add an item on the Items page", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const user = seededUser();
  const name = uniqueName("journey-item");
  const items = page.getByTestId("items-list").getByTestId("item");

  await test.step("1. sign in with the seeded user and land on Items", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByTestId("email-input").fill(user.email);
    await page.getByTestId("password-input").fill(user.password);
    await page.getByTestId("login-submit").click();
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${user.email}`);
  });

  await test.step("2. a whitespace-only name shows the server error", async () => {
    await expect(page.getByTestId("add-item-form")).toBeVisible();
    const before = await items.count();
    await submitItem(page, "   ");
    await expect.soft(page.getByTestId("item-error")).toBeVisible();
    await expect.soft(page.getByTestId("item-error")).toHaveText("name is required");
    await expect.soft(items).toHaveCount(before);
  });

  await test.step("3. a unique name is added, the input cleared, the error hidden", async () => {
    await submitItem(page, name);
    await expect.soft(items.filter({ hasText: name })).toHaveText(name);
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. after a reload the item is still listed and no error shows", async () => {
    await page.reload();
    await expect(items.filter({ hasText: name })).toHaveText(name);
    await expect(page.getByTestId("item-error")).toBeHidden();
  });
});
