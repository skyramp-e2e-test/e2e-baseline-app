// Journey: from the home page, open Items, add two items (one with surrounding spaces) and
// see both listed, trimmed, before and after a reload. Steps use expect.soft so one failed
// check does not hide the steps after it.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { uiUrl, uniqueSuffix } from "../support/items-data";
import { ItemsPage } from "../support/items-page";

const softExpect = expect.configure({ soft: true });

test.use({ viewport: { width: 1280, height: 900 } });

test("add an item on the Items page and see it in the list", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const plain = `ui-item-${uniqueSuffix()}`;
  const trimmed = `ui-trim-${uniqueSuffix()}`;
  const textOf = (name: string) => () => items.item(name).evaluate((el) => el.textContent);

  await test.step("1. open Items from the nav on the home page", async () => {
    await page.goto(`${uiUrl}/`);
    await page.getByTestId("nav-items").click();
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(items.heading).toHaveText("Items");
  });

  await test.step("2. add an item and see it listed", async () => {
    const response = await items.add(plain);
    checkRequestPayload(response.request().postDataJSON(), { name: plain });
    await expect.soft(items.item(plain)).toHaveCount(1);
    await softExpect.poll(textOf(plain)).toBe(plain);
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.nameInput).toHaveValue("");
  });

  await test.step("3. add an item with surrounding spaces and see it listed without them", async () => {
    const response = await items.add(`   ${trimmed}   `);
    checkRequestPayload(response.request().postDataJSON(), { name: `   ${trimmed}   ` });
    await expect.soft(items.item(trimmed)).toHaveCount(1);
    await softExpect.poll(textOf(trimmed)).toBe(trimmed);
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. reload and see both items still listed", async () => {
    await page.reload();
    await expect.soft(items.item(plain)).toHaveCount(1);
    await softExpect.poll(textOf(plain)).toBe(plain);
    await expect.soft(items.item(trimmed)).toHaveCount(1);
    await softExpect.poll(textOf(trimmed)).toBe(trimmed);
  });
});
