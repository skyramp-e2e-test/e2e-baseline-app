// Items page: an item added with the Add item button is listed (requirements.csv AC1),
// saved, and shown without surrounding spaces (EWA-7 AC1).
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { uniqueSuffix } from "../support/items-data";
import { ItemsPage } from "../support/items-page";

const pageTimeout = 15000;

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test.describe("Items page Add item", () => {
  test("the added name appears in the list, with no error and the field cleared", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `ui-item-${uniqueSuffix()}`;

    await items.open();
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);

    await expect(items.item(name)).toHaveCount(1);
    await expect.poll(() => items.item(name).evaluate((el) => el.textContent)).toBe(name);
    await expect(items.error).toBeHidden();
    await expect(items.nameInput).toHaveValue("");
  });

  test("the added item is still listed after the page is reloaded", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `ui-item-${uniqueSuffix()}`;

    await items.open();
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect(items.item(name)).toHaveCount(1);

    await page.reload();
    await expect(items.item(name)).toHaveCount(1);
    await expect.poll(() => items.item(name).evaluate((el) => el.textContent)).toBe(name);
  });

  test("a name entered with surrounding spaces is listed without them", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `ui-trim-${uniqueSuffix()}`;

    await items.open();
    const response = await items.add(`   ${name}   `);
    checkRequestPayload(response.request().postDataJSON(), { name: `   ${name}   ` });
    expect(response.status()).toBe(201);

    await expect(items.item(name)).toHaveCount(1);
    await expect.poll(() => items.item(name).evaluate((el) => el.textContent)).toBe(name);
    await expect(items.error).toBeHidden();
  });
});
