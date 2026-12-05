// Recorded with the Skyramp walk helper, then fitted to the page objects and strengthened.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage, SkyrampClient } from "@skyramp/skyramp";
import { HomePage, ItemsPage, LoginPage, UI_URL } from "../support/pages";
import { APP_URL, body, createItem, credentials, uniqueName } from "../support/app-api";

// The app has no route to delete an item: items these tests create stay, named "ui-item-<time>-<random>".

test.use({ viewport: { width: 1280, height: 900 } });

test.describe("login and items pages", () => {
  test("the login page shows the error after a wrong password", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const login = new LoginPage(page);
    await login.goto();
    await expect(login.error()).toBeHidden();
    await login.signIn(credentials().email, "wrong-password");
    await expect(page).toHaveURL(`${UI_URL}/login?error=1`);
    await expect(login.error()).toBeVisible();
    await expect(login.error()).toHaveText("Invalid email or password.");
  });

  test("the items page lists the stored items in order", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const client = new SkyrampClient();
    const name = uniqueName("ui-item");
    await createItem(client, name);
    const listResponse = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
    const names = body(listResponse).map((i: any) => i.name);

    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.item(name)).toHaveText(name);
    // Other tests may add items after the read above: the page shows at least what the API listed, in its order.
    const shown = await items.items().allTextContents();
    expect(shown.slice(0, names.length)).toStrictEqual(names);
  });

  test("adding an item through the form lists it without a reload and clears the input", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName("ui-item");
    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.list()).toBeVisible();
    await items.nameInput().fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton().click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);

    await expect(items.item(name)).toHaveText(name);
    await expect(items.nameInput()).toHaveValue("");
    await expect(items.error()).toBeHidden();

    await page.reload();
    await expect(items.item(name)).toHaveText(name);
  });

  test("submitting a blank name shows the server's refusal and adds nothing", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.list()).toBeVisible();
    const before = await items.items().allTextContents();
    await items.nameInput().fill("   ");
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton().click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: "   " });
    expect(response.status()).toBe(400);

    await expect(items.error()).toBeVisible();
    await expect(items.error()).toHaveText("name is required");
    await expect(items.items()).toHaveText(before);
  });

  test("the home and items pages show who is signed in", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = credentials();
    const home = new HomePage(page);
    const login = new LoginPage(page);
    const items = new ItemsPage(page);

    await home.goto();
    await expect(home.userStatus()).toHaveText("You are not signed in.");
    await home.loginLink().click();
    await login.signIn(email, password);
    await expect(page).toHaveURL(`${UI_URL}/items`);
    await expect(items.userStatus()).toHaveText(`Signed in as ${email}`);
    await items.logout().click();
    await expect(page).toHaveURL(`${UI_URL}/`);
    await expect(home.userStatus()).toHaveText("You are not signed in.");
  });
});
