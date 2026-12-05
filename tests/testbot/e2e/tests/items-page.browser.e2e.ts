// Browser tests for the home, login and items pages. Started from a Skyramp walk recording.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { APP_URL, createItem, credentials, deleteItemsNamed, listItems, uniqueName } from "../support/app-api";

const pageTimeout = 15000;
const created: string[] = [];

test.use({ viewport: { width: 1280, height: 900 } });

test.afterAll(async () => {
  await deleteItemsNamed(created);
});

async function signInThroughForm(page: Page, email: string, password: string) {
  await page.getByTestId("email-input").fill(email);
  await page.getByTestId("password-input").fill(password);
  await page.getByTestId("login-submit").click();
}

async function openSignedInItemsPage(page: Page) {
  const { username, password } = credentials();
  await page.goto(`${APP_URL}/login`);
  await signInThroughForm(page, username, password);
  await expect(page).toHaveURL(`${APP_URL}/items`);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username.toLowerCase()}`);
}

test("a visitor signs in, is refused a blank item, adds an item and signs out", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();
  const name = uniqueName("ui");
  created.push(name);
  const expectedPayload = { name };

  await test.step("1. home page, anonymous", async () => {
    await page.goto(`${APP_URL}/`);
    await expect.soft(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  });

  await test.step("2. failed sign-in shows the error", async () => {
    await page.getByTestId("nav-login").click();
    await signInThroughForm(page, username, "wrong");
    await expect.soft(page).toHaveURL(`${APP_URL}/login?error=1`);
    await expect.soft(page.getByTestId("login-error")).toBeVisible();
    await expect.soft(page.getByTestId("login-error")).toHaveText("Invalid email or password.");
  });

  await test.step("3. sign in with the right password", async () => {
    await signInThroughForm(page, username, password);
    await expect(page).toHaveURL(`${APP_URL}/items`);
  });

  await test.step("4. items page shows the user and the stored items", async () => {
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username.toLowerCase()}`);
    const names = (await listItems()).map((i) => i.name);
    await expect.soft(page.getByTestId("item")).toHaveText(names);
  });

  await test.step("5. a blank name shows the server's error", async () => {
    const before = await page.getByTestId("item").count();
    await page.getByTestId("item-name-input").fill("   ");
    const response = page.waitForResponse("**/api/items");
    await page.getByTestId("add-item-submit").click();
    expect.soft((await response).status()).toBe(400);
    await expect.soft(page.getByTestId("item-error")).toBeVisible();
    await expect.soft(page.getByTestId("item-error")).toHaveText("name is required");
    await expect.soft(page.getByTestId("item")).toHaveCount(before);
  });

  await test.step("6. adding an item lists it without a reload", async () => {
    await page.getByTestId("item-name-input").fill(name);
    const response = page.waitForResponse("**/api/items");
    await page.getByTestId("add-item-submit").click();
    checkRequestPayload((await response).request().postDataJSON(), expectedPayload);
    await expect.soft(page.getByTestId("item").filter({ hasText: name })).toHaveCount(1);
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    // The added item persists after a reload of the items page.
    await page.reload();
    await expect.soft(page.getByTestId("item").filter({ hasText: name })).toHaveCount(1);
  });

  await test.step("7. sign out lands home, signed out", async () => {
    await page.getByTestId("logout-button").click();
    await expect(page).toHaveURL(`${APP_URL}/`);
    await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  });
});

test("the signed-in items page shows the user and lists the stored items in order", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName("ui-listed");
  created.push(name);
  expect((await createItem(name)).status).toBe(201);
  await openSignedInItemsPage(page);
  await expect(page.getByTestId("item").filter({ hasText: name })).toHaveCount(1);
  const names = (await listItems()).map((i) => i.name);
  await expect(page.getByTestId("item")).toHaveText(names);
});

test("adding an item on the items page lists it without a reload and clears the input", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName("ui-add");
  created.push(name);
  await openSignedInItemsPage(page);
  await page.getByTestId("item-name-input").fill(name);
  const response = page.waitForResponse("**/api/items");
  await page.getByTestId("add-item-submit").click();
  checkRequestPayload((await response).request().postDataJSON(), { name });
  await expect(page.getByTestId("item").filter({ hasText: name })).toHaveCount(1);
  await expect(page.getByTestId("item-name-input")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();
  expect((await listItems()).filter((i) => i.name === name)).toHaveLength(1);
});

test("a whitespace-only name on the items page shows 'name is required' and adds nothing", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await openSignedInItemsPage(page);
  await expect(page.getByTestId("items-list")).toBeAttached();
  const before = await page.getByTestId("item").count();
  await page.getByTestId("item-name-input").fill("   ");
  await page.getByTestId("add-item-submit").click();
  await expect(page.getByTestId("item-error")).toBeVisible();
  await expect(page.getByTestId("item-error")).toHaveText("name is required");
  await expect(page.getByTestId("item")).toHaveCount(before);
});

test("a failed sign-in shows 'Invalid email or password.' and the home page shows signed out", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username } = credentials();
  await page.goto(`${APP_URL}/`);
  await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  await page.goto(`${APP_URL}/login`);
  await signInThroughForm(page, username, "wrong");
  await expect(page).toHaveURL(`${APP_URL}/login?error=1`);
  await expect(page.getByTestId("login-error")).toBeVisible();
  await expect(page.getByTestId("login-error")).toHaveText("Invalid email or password.");
});
