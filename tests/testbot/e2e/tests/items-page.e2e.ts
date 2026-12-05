// Browser tests of the sign-in and items pages (from a Skyramp walk recording).
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage, uniqueSuffix } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const pageTimeout = 15000;
const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", "http://localhost:3000");

test.use({ viewport: { width: 1280, height: 900 } });

function login(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

const postItem = (page: Page) =>
  page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");

async function signIn(page: Page, email: string, password: string) {
  await page.goto(`${baseUrl}/login`);
  await page.getByTestId("email-input").fill(email);
  await page.getByTestId("password-input").fill(password);
  await page.getByTestId("login-submit").click();
}

test.describe("items page", () => {
  test("a signed-in user adds an item and sees a blank name refused", async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = login();
    const name = uniqueSuffix("walk-item");
    const items = page.getByTestId("items-list").getByTestId("item");

    await test.step("sign in from /login", async () => {
      await signIn(page, email, password);
      await expect(page).toHaveURL(`${baseUrl}/items`);
    });

    await test.step("the status line names the signed-in user", async () => {
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email.trim().toLowerCase()}`);
    });

    await test.step("add an item", async () => {
      await page.getByTestId("item-name-input").fill(name);
      const responsePromise = postItem(page);
      await page.getByTestId("add-item-submit").click();
      const response = await responsePromise;
      checkRequestPayload(response.request().postDataJSON(), { name });
      expect.soft(response.status()).toBe(201);
      await expect.soft(items.filter({ hasText: name })).toHaveCount(1);
      await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
    });

    await test.step("after a reload the user is still signed in and the item is listed", async () => {
      await page.reload();
      await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email.trim().toLowerCase()}`);
      await expect(items.filter({ hasText: name })).toHaveCount(1);
    });

    await test.step("a name of only spaces is refused", async () => {
      const before = await items.count();
      await page.getByTestId("item-name-input").fill("   ");
      const responsePromise = postItem(page);
      await page.getByTestId("add-item-submit").click();
      const response = await responsePromise;
      checkRequestPayload(response.request().postDataJSON(), { name: "   " });
      await expect.soft(page.getByTestId("item-error")).toBeVisible();
      await expect.soft(page.getByTestId("item-error")).toHaveText("name is required");
      await expect.soft(items).toHaveCount(before);
    });
  });

  test("a whitespace-only name shows the server refusal and adds nothing", async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = login();
    await signIn(page, email, password);
    await expect(page).toHaveURL(`${baseUrl}/items`);
    const items = page.getByTestId("items-list").getByTestId("item");
    // Reload and wait for the list to load before counting it.
    const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await page.reload();
    await loaded;
    const before = await items.count();
    await page.getByTestId("item-name-input").fill("   ");
    const responsePromise = postItem(page);
    await page.getByTestId("add-item-submit").click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: "   " });
    expect(response.status()).toBe(400);
    await expect(page.getByTestId("item-error")).toBeVisible();
    await expect(page.getByTestId("item-error")).toHaveText("name is required");
    await expect(items).toHaveCount(before);
  });
});
