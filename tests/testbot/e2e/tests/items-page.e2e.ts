// Recorded with the Skyramp walk helper, then fitted to the page objects in ../support/pages.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { APP_URL, credentials, unique } from "../support/app-client";
import { ItemsPage, LoginPage, NavBar } from "../support/pages";

test.use({ viewport: { width: 1280, height: 900 } });

test("signing in and adding an item lists it on the items page", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  const name = unique("ui-item");
  const nav = new NavBar(page);
  const login = new LoginPage(page);
  const items = new ItemsPage(page);

  await test.step("open the login page from the nav", async () => {
    await page.goto(`${APP_URL}/`);
    await nav.loginLink().click();
    await expect.soft(page).toHaveURL(`${APP_URL}/login`);
    await expect.soft(login.heading()).toBeVisible();
  });

  await test.step("sign in through the form", async () => {
    await login.signIn(email, password);
    await expect.soft(page).toHaveURL(`${APP_URL}/items`);
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${email.toLowerCase()}`);
  });

  await test.step("add an item", async () => {
    await items.nameInput().fill(name);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await items.addButton().click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.nameInput()).toHaveValue("");
    await expect.soft(items.error()).toBeHidden();
  });

  await test.step("the item and sign-in persist after a reload", async () => {
    await page.reload();
    await expect(items.item(name)).toHaveText(name);
    await expect(items.userStatus()).toHaveText(`Signed in as ${email.toLowerCase()}`);
    await expect(items.nameInput()).toHaveValue("");
    await expect(items.error()).toBeHidden();
  });
});
