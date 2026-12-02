// Journey: sign in and add an item on the Items page (requirements.csv AC1, EWA-7 AC1).
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { uniqueName } from "../support/items-api";
import { ItemsPage, LoginPage, uiCredentials } from "../support/items-page";

test("sign in, add an item with surrounding spaces, see it trimmed and kept after reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiCredentials();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const name = uniqueName("ui-j1");

  await test.step("1. sign in on /login and land on /items", async () => {
    await login.goto();
    await login.signIn(username, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. add the item from the New item form", async () => {
    const response = await items.addItem(`  ${name}  `);
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    await expect.soft(items.item(name)).toBeVisible();
    await expect.soft.poll(() => items.item(name).textContent()).toBe(name);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. reload /items and see the item still listed", async () => {
    await page.reload();
    await expect(items.item(name)).toHaveCount(1);
    await expect.poll(() => items.item(name).textContent()).toBe(name);
  });
});
