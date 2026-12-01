// Adding an item on the Items page (requirements.csv AC1), with its name trimmed (EWA-7 AC1).
// Recorded with the Skyramp walk helper, then strengthened.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const pageTimeout = 15000;
const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", "http://localhost:3000");

test.use({
  viewport: { width: 1280, height: 900 },
});

test("adds an item from the Items page and lists it by its trimmed name, also after reload", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);

  const name = `Journey Lamp ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const padded = `  ${name}  `;
  const list = page.getByTestId("items-list");
  const entry = list.getByTestId("item").filter({ hasText: name });

  await test.step("1. open Items from the nav", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-items").click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(page.getByRole("heading", { name: "Items" })).toHaveText("Items");
    await expect(page.getByTestId("add-item-form")).toBeVisible();
    await expect(page.getByLabel("New item")).toBeVisible();
    await expect(page.getByTestId("add-item-submit")).toHaveText("Add item");
  });

  await test.step("2. type a padded name and click Add item", async () => {
    // Count page loads, so the list must be updated without a reload.
    let loads = 0;
    page.on("load", () => loads++);
    await page.getByTestId("item-name-input").fill(padded);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await page.getByTestId("add-item-submit").click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: padded });
    expect.soft(response.status()).toBe(201);

    // toHaveText trims whitespace, so read the raw text to tell a trimmed name from a padded one.
    await expect.soft(entry).toHaveCount(1);
    await expect.configure({ soft: true }).poll(() => entry.textContent()).toBe(name);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    expect.soft(loads).toBe(0);
  });

  await test.step("3. reload and see the item once", async () => {
    await page.reload();
    await expect(entry).toHaveCount(1);
    await expect.poll(() => entry.textContent()).toBe(name);
  });
});
