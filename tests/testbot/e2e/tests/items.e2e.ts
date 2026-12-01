// Browser tests of the Items page: adding an item with the Add item button
// (requirements.csv AC1), with its name trimmed (EWA-7 AC1).
import { randomUUID } from "crypto";
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const pageTimeout = 15000;
const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || "http://localhost:3000";

// Items created here are named with this prefix; the app has no delete route,
// so .skyramp/cleanup/delete-test-items.sh removes them.
const unique = (label: string) => `tb-${label}-${randomUUID()}`;

test.use({ viewport: { width: 1280, height: 900 } });

const input = (page: Page) => page.getByTestId("item-name-input");
const submit = (page: Page) => page.getByTestId("add-item-submit");
const itemsList = (page: Page) => page.getByTestId("items-list");
const itemNamed = (page: Page, name: string) =>
  itemsList(page).getByTestId("item").filter({ hasText: name });
const itemError = (page: Page) => page.getByTestId("item-error");

async function openItems(page: Page) {
  await page.goto(`${baseUrl}/items`);
  await expect(page.getByRole("heading", { name: "Items" })).toBeVisible();
  await expect(page.getByTestId("add-item-form")).toBeVisible();
  await expect(itemsList(page)).toBeAttached();
}

/** Types `typed`, clicks Add item and checks the POST /api/items body the page sent. */
async function addItem(page: Page, typed: string) {
  await input(page).fill(typed);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST"
  );
  await submit(page).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name: typed });
  expect(response.status()).toBe(201);
}

test.describe("Items page: Add item", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
  });

  test("shows the added name in the list without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = unique("ui");
    await openItems(page);
    await addItem(page, name);

    await expect(itemNamed(page, name)).toHaveCount(1);
    await expect(itemNamed(page, name)).toHaveText(name);
    await expect(input(page)).toHaveValue("");
    await expect(itemError(page)).toBeHidden();
  });

  test("still lists the added item once after a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = unique("ui");
    await openItems(page);
    await addItem(page, name);
    await expect(itemNamed(page, name)).toHaveCount(1);

    await page.reload();
    await expect(itemNamed(page, name)).toHaveCount(1);
    await expect(itemNamed(page, name)).toHaveText(name);
  });

  test("shows a name typed with surrounding spaces trimmed", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = unique("ui-sp");
    await openItems(page);
    await addItem(page, `  ${name}  `);

    await expect(itemNamed(page, name)).toHaveCount(1);
    await expect(itemNamed(page, name)).toHaveJSProperty("textContent", name);
  });

  test("user adds an item with surrounding spaces and sees it trimmed, before and after a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = unique("ui-j");

    await test.step("1. open the Items page", async () => {
      await openItems(page);
      await expect.soft(input(page)).toBeVisible();
      await expect.soft(submit(page)).toHaveText("Add item");
    });

    await test.step("2. type a name with surrounding spaces and click Add item", async () => {
      await addItem(page, `  ${name}  `);
      await expect.soft(itemNamed(page, name)).toHaveCount(1);
      await expect.soft(itemNamed(page, name)).toHaveJSProperty("textContent", name);
      await expect.soft(input(page)).toHaveValue("");
      await expect.soft(itemError(page)).toBeHidden();
    });

    await test.step("3. reload the page", async () => {
      await page.reload();
      await expect.soft(itemNamed(page, name)).toHaveCount(1);
      await expect.soft(itemNamed(page, name)).toHaveText(name);
      await expect.soft(itemError(page)).toBeHidden();
    });
  });
});
