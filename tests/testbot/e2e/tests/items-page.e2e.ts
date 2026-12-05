// Started from a Skyramp walk recording of signing in and adding items on /items.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { credentials, unique } from "../support/app-api";

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || "http://localhost:3000";

test.use({ viewport: { width: 1280, height: 900 } });

async function signInThroughForm(page: Page) {
  const { email, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  const itemsLoaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.getByRole("button", { name: "Sign in" }).click();
  await itemsLoaded;
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email.toLowerCase()}`);
}

/** Types a name, clicks Add item and returns the POST /api/items it sent, once answered. */
async function addItem(page: Page, name: string) {
  await page.getByTestId("item-name-input").fill(name);
  const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  return response;
}

const listedItem = (page: Page, name: string) =>
  page.getByTestId("items-list").getByTestId("item").filter({ hasText: new RegExp(`^${name}$`) });

test.describe("items page", () => {
  test("sign in, add an item and see a blank name refused", async ({ page: playwrightPage }) => {
    const page = newSkyrampPlaywrightPage(playwrightPage);
    const name = unique("journey");

    await test.step("1. sign in on /login and land on /items", async () => {
      await signInThroughForm(page);
    });

    await test.step("2. add an item and see it listed", async () => {
      const response = await addItem(page, name);
      expect.soft(response.status()).toBe(201);
      await expect.soft(listedItem(page, name)).toHaveCount(1);
      await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
    });

    await test.step("3. a blank name shows the refusal and leaves the list as it was", async () => {
      const before = await page.getByTestId("item").count();
      const response = await addItem(page, "   ");
      expect.soft(response.status()).toBe(400);
      await expect.soft(page.getByTestId("item-error")).toBeVisible();
      await expect.soft(page.getByTestId("item-error")).toHaveText("name is required");
      await expect.soft(page.getByTestId("item")).toHaveCount(before);
      await expect.soft(listedItem(page, name)).toHaveCount(1);
    });
  });

  test("adding an item shows it in the list without a reload", async ({ page: playwrightPage }) => {
    const page = newSkyrampPlaywrightPage(playwrightPage);
    const name = unique("page-item");
    await signInThroughForm(page);
    const response = await addItem(page, name);
    expect(response.status()).toBe(201);
    await expect(listedItem(page, name)).toHaveCount(1);
    await expect(page.getByTestId("item-name-input")).toHaveValue("");
    await expect(page.getByTestId("item-error")).toBeHidden();
  });

  test("a whitespace-only name shows the server's refusal", async ({ page: playwrightPage }) => {
    const page = newSkyrampPlaywrightPage(playwrightPage);
    await signInThroughForm(page);
    const listed = page.getByTestId("item");
    const before = await listed.count();
    const response = await addItem(page, "   ");
    expect(response.status()).toBe(400);
    await expect(page.getByTestId("item-error")).toBeVisible();
    await expect(page.getByTestId("item-error")).toHaveText("name is required");
    await expect(listed).toHaveCount(before);
  });
});
