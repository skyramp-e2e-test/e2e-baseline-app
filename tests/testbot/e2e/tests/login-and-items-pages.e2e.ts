// Built from the Skyramp walk of the sign-in journey, one test per page behaviour.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { randomUUID } from "crypto";
import { HomePage, ItemsPage, LoginPage, uiCredentials } from "../support/pages";

const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", "http://localhost:3000");

test.use({ viewport: { width: 1280, height: 900 } });

test("login page shows an error after bad credentials", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username } = uiCredentials();
  const login = new LoginPage(page);
  await page.goto(`${baseUrl}/login`);
  await expect(login.error).toBeHidden();
  await login.signIn(username, "wrong-password");
  await expect(page).toHaveURL(/\/login\?error=1$/);
  await expect(login.error).toBeVisible();
  await expect(login.error).toHaveText("Invalid email or password.");
});

test("signing in lands on the items page showing the signed-in user", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiCredentials();
  const login = new LoginPage(page);
  await page.goto(`${baseUrl}/login`);
  await login.signIn(username, password);
  await expect(page).toHaveURL(/\/items$/);
  await expect(new ItemsPage(page).userStatus).toHaveText(`Signed in as ${username.toLowerCase()}`);
});

test("adding an item shows it without a reload and clears the input", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  // The app has no route to delete items: the name is unique and prefixed so it can be found.
  const name = `testbot-page-${randomUUID()}`;
  const items = new ItemsPage(page);
  await page.goto(`${baseUrl}/items`);
  let navigated = false;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) navigated = true;
  });
  const response = await items.add(name);
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);
  await expect(items.item(name)).toHaveCount(1);
  await expect(items.item(name)).toHaveText(name);
  await expect(items.nameInput).toHaveValue("");
  await expect(items.error).toBeHidden();
  expect(navigated).toBe(false);
});

test("a whitespace-only item name is refused with the server's error", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  // Seed one item so the list has something to compare.
  const seeded = `testbot-page-${randomUUID()}`;
  await page.request.post(`${baseUrl}/api/items`, { data: { name: seeded } });
  await page.goto(`${baseUrl}/items`);
  await expect(items.item(seeded)).toHaveCount(1);
  const before = await items.items.count();
  const response = await items.add("   ");
  checkRequestPayload(response.request().postDataJSON(), { name: "   " });
  expect(response.status()).toBe(400);
  await expect(items.error).toBeVisible();
  await expect(items.error).toHaveText("name is required");
  await expect(items.items).toHaveCount(before);
});

test("home page shows the sign-in status signed out and signed in", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiCredentials();
  const home = new HomePage(page);
  await page.goto(`${baseUrl}/`);
  await home.expectStatus("You are not signed in.");
  await page.goto(`${baseUrl}/login`);
  await new LoginPage(page).signIn(username, password);
  await expect(page).toHaveURL(/\/items$/);
  await page.goto(`${baseUrl}/`);
  await home.expectStatus(`Signed in as ${username.toLowerCase()}`);
});
