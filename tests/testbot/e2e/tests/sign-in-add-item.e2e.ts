// Recorded with the Skyramp walk helper, then fitted to the page objects and given a check per step.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { randomUUID } from "crypto";
import { HomePage, ItemsPage, LoginPage, uiCredentials } from "../support/pages";

const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", "http://localhost:3000");

test.use({ viewport: { width: 1280, height: 900 } });

test("user signs in after a failed attempt and adds an item that persists", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiCredentials();
  const email = username.toLowerCase();
  // The app has no route to delete items: the name is unique and prefixed so it can be found.
  const itemName = `testbot-journey-${randomUUID()}`;
  const home = new HomePage(page);
  const login = new LoginPage(page);
  const items = new ItemsPage(page);

  await test.step("1. home page shows the user is signed out", async () => {
    await page.goto(`${baseUrl}/`);
    await expect.soft(home.userStatus).toHaveText("You are not signed in.");
  });

  await test.step("2. a wrong password shows the login error", async () => {
    await home.loginLink.click();
    await expect(page).toHaveURL(/\/login$/);
    await login.signIn(username, "wrong-password");
    await expect.soft(page).toHaveURL(/\/login\?error=1$/);
    await expect.soft(login.error).toBeVisible();
    await expect.soft(login.error).toHaveText("Invalid email or password.");
  });

  await test.step("3. valid credentials land on the items page signed in", async () => {
    await login.signIn(username, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("4. adding an item lists it and clears the input", async () => {
    const response = await items.add(itemName);
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.item(itemName)).toHaveCount(1);
    await expect.soft(items.item(itemName)).toHaveText(itemName);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await expect.soft(page).toHaveURL(/\/items$/);
  });

  await test.step("5. a whitespace-only name is refused with the server's error", async () => {
    const before = await items.items.count();
    const response = await items.add("   ");
    checkRequestPayload(response.request().postDataJSON(), { name: "   " });
    expect.soft(response.status()).toBe(400);
    await expect.soft(items.error).toBeVisible();
    await expect.soft(items.error).toHaveText("name is required");
    await expect.soft(items.items).toHaveCount(before);
  });

  await test.step("6. the added item is still listed after a reload", async () => {
    await page.reload();
    await expect(items.item(itemName)).toHaveCount(1);
    await expect(items.item(itemName)).toHaveText(itemName);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });
});
