// Browser tests for adding an item on the Items page (requirements.csv AC1, EWA-7 AC1).
// Started from a Skyramp walk recording. The app has no route to delete items, so items these
// tests add stay in the app; each is named with the "Testbot UI" prefix and a run-unique suffix.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Locator, Page } from "@playwright/test";

const pageTimeout = 15000;
const baseUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_SERVICE_URL_E2E_BASELINE_APP || "http://localhost:3000";

const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

class ItemsPage {
  readonly heading: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly list: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole("heading", { level: 1 });
    this.nameInput = page.getByTestId("item-name-input");
    this.addButton = page.getByTestId("add-item-submit");
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
  }

  itemsNamed(name: string): Locator {
    return this.list.getByTestId("item").filter({ hasText: name });
  }

  /** The exact, untrimmed text of each listed item containing the name (toHaveText would trim it). */
  shownTexts(name: string) {
    return this.itemsNamed(name).evaluateAll((els) => els.map((e) => e.textContent));
  }

  async openFromHome() {
    await this.page.goto(`${baseUrl}/`);
    await this.page.getByTestId("nav-items").click();
  }

  /** Types the name, clicks Add item, and returns the response to the POST /api/items it sent. */
  async add(typed: string) {
    await this.nameInput.fill(typed);
    const posted = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST"
    );
    await this.addButton.click();
    return posted;
  }
}

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test("adding an item with surrounding spaces lists its trimmed name, and it stays after reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const name = `Testbot UI Journey ${unique()}`;
  const typed = `   ${name}   `;

  await test.step("1. open the Items page from the home page nav", async () => {
    await items.openFromHome();
    await expect.soft(page).toHaveURL(/\/items$/);
    await expect.soft(items.heading).toHaveText("Items");
    await expect.soft(page.getByTestId("add-item-form")).toBeVisible();
    await expect.soft(page.getByText("New item")).toBeVisible();
  });

  await test.step("2. add an item whose name has surrounding spaces", async () => {
    const response = await items.add(typed);
    checkRequestPayload(response.request().postDataJSON(), { name: typed });
    expect.soft(response.status()).toBe(201);
    await expect.configure({ soft: true }).poll(() => items.shownTexts(name)).toEqual([name]);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. reload the page: the item is still listed once, trimmed", async () => {
    await page.reload();
    await expect(items.heading).toHaveText("Items");
    await expect.poll(() => items.shownTexts(name)).toEqual([name]);
  });
});

test("an item added with Add item is shown in the list without a reload and kept after one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const name = `Testbot UI Added ${unique()}`;

  await test.step("add the item", async () => {
    await items.openFromHome();
    await expect(items.heading).toHaveText("Items");
    let reloaded = false;
    page.once("load", () => (reloaded = true));
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.configure({ soft: true }).poll(() => items.shownTexts(name)).toEqual([name]);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    expect.soft(reloaded).toBe(false);
  });

  await test.step("reload: the item is listed exactly once", async () => {
    await page.reload();
    await expect(items.heading).toHaveText("Items");
    await expect.poll(() => items.shownTexts(name)).toEqual([name]);
  });
});

test("a name typed with surrounding spaces is shown without them, before and after reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const name = `Testbot UI Spaced ${unique()}`;

  await page.goto(`${baseUrl}/items`);
  await expect(items.heading).toHaveText("Items");
  const response = await items.add(`   ${name}   `);
  checkRequestPayload(response.request().postDataJSON(), { name: `   ${name}   ` });
  expect.soft(response.status()).toBe(201);
  expect.soft((await response.json()).name).toBe(name);
  await expect.configure({ soft: true }).poll(() => items.shownTexts(name)).toEqual([name]);

  await page.reload();
  await expect(items.heading).toHaveText("Items");
  await expect.poll(() => items.shownTexts(name)).toEqual([name]);
});
