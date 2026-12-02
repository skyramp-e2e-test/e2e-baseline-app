// Items page: adding an item from the form (requirements.csv AC1, EWA-7 AC1).
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { uniqueName } from "../support/items-api";
import { ItemsPage, LoginPage, uiCredentials } from "../support/items-page";

test.describe("Items page add item", () => {
  test.beforeEach(async ({ page }) => {
    const { username, password } = uiCredentials();
    const login = new LoginPage(page);
    await login.goto();
    await login.signIn(username, password);
    await expect(page).toHaveURL(/\/items$/);
  });

  test("clicking Add item shows the name in the list without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = uniqueName("ui-add");

    const response = await items.addItem(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);

    await expect(items.item(name)).toBeVisible();
    await items.expectItemTextExactly(name);
    await expect(items.nameInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  });

  test("an added item is still listed after reloading the page", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = uniqueName("ui-add");

    const response = await items.addItem(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect(items.item(name)).toBeVisible();

    await page.reload();
    await expect(items.item(name)).toBeVisible();
    await items.expectItemTextExactly(name);
  });

  test("a name typed with surrounding spaces is listed trimmed", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = uniqueName("ui-trim");

    const response = await items.addItem(`  ${name}  `);
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });

    await expect(items.item(name)).toBeVisible();
    await items.expectItemTextExactly(name);
  });
});
