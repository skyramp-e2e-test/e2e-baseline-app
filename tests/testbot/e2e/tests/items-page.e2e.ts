// The items page: sign in, add an item, a refused blank add, and the signed-in status.
// Recorded with the Skyramp walk helper, then fitted: steps marked, fixed waits replaced, outcomes asserted.
import { test, expect, checkRequestPayload, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { randomUUID } from "crypto";

const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", "http://localhost:3000");

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

/** The items page's elements, by their test ids. */
function itemsPage(page: Page) {
  return {
    userStatus: page.getByTestId("user-status"),
    nameInput: page.getByTestId("item-name-input"),
    submit: page.getByTestId("add-item-submit"),
    error: page.getByTestId("item-error"),
    list: page.getByTestId("items-list"),
    items: page.getByTestId("items-list").getByTestId("item"),
    logout: page.getByTestId("logout-button"),
    navItems: page.getByTestId("nav-items"),
  };
}

async function signIn(page: Page): Promise<void> {
  const { email, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

/** Submits the add form and returns the POST /api/items response. */
async function submitName(page: Page, value: string) {
  const ui = itemsPage(page);
  await ui.nameInput.fill(value);
  const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  await ui.submit.click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name: value });
  return response;
}

test.describe("items page", () => {
  test("signed-in user adds an item, a blank one is refused, and signing out shows it", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const ui = itemsPage(page);
    const { email } = credentials();
    const name = `ui-${randomUUID()}`;

    await test.step("1. sign in at /login", async () => {
      await signIn(page);
      await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    });
    await test.step("2. the page shows who is signed in", async () => {
      await expect.soft(ui.userStatus).toHaveText(`Signed in as ${email}`);
    });
    await test.step("3. add a new item", async () => {
      await expect(ui.list).toBeVisible();
      const response = await submitName(page, name);
      expect.soft(response.status()).toBe(201);
      await expect.soft(ui.items.filter({ hasText: name })).toHaveCount(1);
      await expect.soft(ui.nameInput).toHaveValue("");
      await expect.soft(ui.error).toBeHidden();
    });
    let countBefore = 0;
    await test.step("4. a blank name is refused with the server's error", async () => {
      countBefore = await ui.items.count();
      const response = await submitName(page, "   ");
      expect.soft(response.status()).toBe(400);
      await expect.soft(ui.error).toBeVisible();
      await expect.soft(ui.error).toHaveText("name is required");
      await expect.soft(ui.items).toHaveCount(countBefore);
    });
    await test.step("5. sign out, open Items again: not signed in", async () => {
      await ui.logout.click();
      await expect.soft(page).toHaveURL(`${baseUrl}/`);
      await ui.navItems.click();
      await expect(page).toHaveURL(`${baseUrl}/items`);
      await expect.soft(ui.userStatus).toHaveText("You are not signed in.");
    });
    await test.step("outcome: after a reload the added item is still listed and the blank one is not", async () => {
      await page.reload();
      await expect(ui.items.filter({ hasText: name })).toHaveCount(1);
      await expect(ui.items.filter({ hasText: /^\s*$/ })).toHaveCount(0);
      await expect(ui.userStatus).toHaveText("You are not signed in.");
    });
  });
});
