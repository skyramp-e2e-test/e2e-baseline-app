// Browser tests of /items: requirements.csv AC1 and EWA-7 AC1.
import { randomUUID } from "node:crypto";
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", "http://localhost:3000");

test.use({
  viewport: { width: 1280, height: 900 },
});

/** Elements of /items. */
function itemsPage(page: Page) {
  const list = page.getByTestId("items-list");
  return {
    navItems: page.getByTestId("nav-items"),
    heading: page.getByRole("heading", { name: "Items", exact: true }),
    nameInput: page.getByLabel("New item"),
    addButton: page.getByRole("button", { name: "Add item" }),
    error: page.getByTestId("item-error"),
    list,
    itemsNamed: (name: string) => list.getByTestId("item").filter({ hasText: name }),
  };
}

/** Submits the form and returns the POST /api/items it sends. */
async function submitItem(page: Page, items: ReturnType<typeof itemsPage>) {
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await items.addButton.click();
  return responsePromise;
}

test("submitting the form shows the new entry at once", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  // Wrap playwright page with Skyramp page
  page = newSkyrampPlaywrightPage(page);
  const items = itemsPage(page);
  const name = `ui-item-${randomUUID()}`;

  await page.goto(`${baseUrl}/`);
  await items.navItems.click();
  await expect(page).toHaveURL(/\/items$/);
  await expect(items.heading).toBeVisible();

  await items.nameInput.fill(name);
  const response = await submitItem(page, items);
  // Validate request payload
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);

  // Raw text, not whitespace-normalised, so surrounding spaces would fail it.
  await expect.poll(() => items.itemsNamed(name).allTextContents()).toEqual([name]);
  await expect(items.error).toBeHidden();
});

test("padded entry shows trimmed before and after a reload", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  // Wrap playwright page with Skyramp page
  page = newSkyrampPlaywrightPage(page);
  const items = itemsPage(page);
  const name = `ui-item-${randomUUID()}`;
  const typed = `  ${name}  `;

  await test.step("1. open /items from the nav", async () => {
    await page.goto(`${baseUrl}/`);
    await items.navItems.click();
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(items.heading).toBeVisible();
    await expect.soft(items.nameInput).toBeVisible();
    await expect.soft(items.addButton).toBeVisible();
  });

  await test.step("2. type a padded name and submit", async () => {
    await items.nameInput.fill(typed);
    const response = await submitItem(page, items);
    // Validate request payload: the page sends what was typed, the server trims it.
    checkRequestPayload(response.request().postDataJSON(), { name: typed });
    // Raw text, not whitespace-normalised, so surrounding spaces would fail it.
    await expect.configure({ soft: true }).poll(() => items.itemsNamed(name).allTextContents()).toEqual([name]);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. reload: the trimmed entry is still there", async () => {
    await page.reload();
    await expect.poll(() => items.itemsNamed(name).allTextContents()).toEqual([name]);
    await expect(items.error).toBeHidden();
  });
});
