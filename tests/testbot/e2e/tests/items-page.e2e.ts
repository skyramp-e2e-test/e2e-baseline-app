// Browser tests for the items page, from the Skyramp walk recording of adding an item.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { APP_URL, createItem, uniqueName } from "../support/app-api";

const pageTimeout = 15000;

test.use({ viewport: { width: 1280, height: 900 } });

function itemRow(page: any, name: string) {
  return page.getByTestId("items-list").getByTestId("item").filter({ hasText: new RegExp(`^${name}$`) });
}

async function openItemsPage(page: any) {
  const listLoaded = page.waitForResponse((r: any) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${APP_URL}/items`);
  await listLoaded;
}

test("lists existing items and adds a new one without a reload", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);

  const existing = uniqueName("api");
  expect((await createItem(existing)).status).toBe(201);
  await openItemsPage(page);
  await expect(itemRow(page, existing)).toHaveCount(1);

  const name = uniqueName("ui");
  const expectedPayload1 = { name };
  let reloaded = false;
  page.on("framenavigated", () => (reloaded = true));

  await page.getByTestId("item-name-input").fill(name);
  const responsePromise0 = page.waitForResponse(
    (r: any) => r.url().endsWith("/api/items") && r.request().method() === "POST"
  );
  await page.getByTestId("add-item-submit").click();
  const response0 = await responsePromise0;
  checkRequestPayload(response0.request().postDataJSON(), expectedPayload1);
  expect(response0.status()).toBe(201);

  await expect(itemRow(page, name)).toHaveCount(1);
  await expect(itemRow(page, existing)).toHaveCount(1);
  await expect(page.getByTestId("item-name-input")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();
  expect(reloaded).toBe(false);
});
