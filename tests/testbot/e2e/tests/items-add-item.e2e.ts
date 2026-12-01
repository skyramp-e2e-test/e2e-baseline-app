// Items page: adding an item with the Add item button (requirements.csv AC1), names trimmed when saved (EWA-7 AC1).
// Recorded with the Skyramp walk helper, then fitted to this package.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page, Response } from "@playwright/test";
import { uiUrl, uniqueName } from "../support/items-api";

const pageTimeout = 15000;

test.use({
  viewport: { width: 1280, height: 900 },
});

function itemsPage(page: Page) {
  const list = page.getByTestId("items-list");
  return {
    heading: page.getByRole("heading", { name: "Items", level: 1 }),
    form: page.getByTestId("add-item-form"),
    input: page.getByTestId("item-name-input"),
    submit: page.getByTestId("add-item-submit"),
    error: page.getByTestId("item-error"),
    list,
    item: (name: string) => list.getByTestId("item").filter({ hasText: name }),
  };
}

function itemPost(page: Page): Promise<Response> {
  return page.waitForResponse(
    (response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/items",
  );
}

/** Opens the Items page from the home page's navigation. */
async function openItemsFromHome(page: Page) {
  const items = itemsPage(page);
  await page.goto(`${uiUrl}/`);
  await page.getByTestId("nav-items").click();
  await expect(page).toHaveURL(`${uiUrl}/items`);
  await expect(items.heading).toBeVisible();
  await expect(items.form).toBeVisible();
  return items;
}

/** Types `typed` into New item and clicks Add item, checking the request the page sends. */
async function addItem(page: Page, typed: string) {
  const items = itemsPage(page);
  await items.input.fill(typed);
  const posted = itemPost(page);
  await items.submit.click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name: typed });
  return response;
}

test.describe("Items page add item", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
  });

  test("clicking Add item shows the new name in the items list without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName("ui-item");
    const items = await openItemsFromHome(page);

    const response = await addItem(page, name);
    expect(response.status()).toBe(201);

    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveText(name);
    await expect(items.input).toHaveValue("");
    await expect(items.error).toBeHidden();
  });

  test("the added item is still listed once after the Items page reloads", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName("ui-item");
    const items = await openItemsFromHome(page);

    await addItem(page, name);
    await expect(items.item(name)).toHaveCount(1);

    await page.reload();
    await expect(items.heading).toBeVisible();
    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveText(name);
  });

  test("journey: add an item with spaces around its name from the Items page", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName("journey");
    let items = itemsPage(page);

    await test.step("1. open the Items page from the navigation", async () => {
      items = await openItemsFromHome(page);
    });

    await test.step("2. add the item with spaces around its name", async () => {
      await addItem(page, `   ${name}   `);
      await expect.soft(items.item(name)).toHaveCount(1);
      // The text content is the trimmed name exactly, with no surrounding spaces.
      await expect.soft(items.item(name)).toHaveText(name, { useInnerText: false });
      expect.soft(await items.item(name).evaluateAll((els) => els.map((el) => el.textContent))).toEqual([name]);
      await expect.soft(items.input).toHaveValue("");
      await expect.soft(items.error).toBeHidden();
    });

    await test.step("3. reload the page and find the item still listed once", async () => {
      await page.reload();
      await expect(items.heading).toBeVisible();
      await expect(items.item(name)).toHaveCount(1);
      expect(await items.item(name).evaluateAll((els) => els.map((el) => el.textContent))).toEqual([name]);
    });
  });
});
