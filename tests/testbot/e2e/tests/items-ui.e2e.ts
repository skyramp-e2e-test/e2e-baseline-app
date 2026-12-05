// Recorded with the Skyramp walk helper, then fitted to the login and items page objects.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { UI_URL, uniqueName } from "../support/app-api";
import { ItemsPage, LoginPage, uiCredentials } from "../support/pages";

test.describe("items page in the browser", () => {
  test("signing in on the login page lands on Items showing the user", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = uiCredentials();
    const login = new LoginPage(page);
    await login.open(UI_URL);
    await login.signIn(username, password);
    await expect(page).toHaveURL(`${UI_URL}/items`);
    await expect(new ItemsPage(page).userStatus).toHaveText(`Signed in as ${username}`);
  });

  test("a wrong password shows the login error", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { username } = uiCredentials();
    const login = new LoginPage(page);
    await login.open(UI_URL);
    await login.signIn(username, "not-the-password");
    await expect(page).toHaveURL(`${UI_URL}/login?error=1`);
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText("Invalid email or password.");
  });

  test("adding an item lists it without a reload and clears the input", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = uiCredentials();
    await new LoginPage(page).open(UI_URL);
    await new LoginPage(page).signIn(username, password);
    const items = new ItemsPage(page);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    let reloaded = false;
    page.on("framenavigated", () => (reloaded = true));
    const name = uniqueName("ui-item");
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveText(name);
    await expect(items.nameInput).toHaveValue("");
    await expect(items.error).toBeHidden();
    expect(reloaded).toBe(false);
  });

  test("a whitespace-only name shows the server's error and adds nothing", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = uiCredentials();
    await new LoginPage(page).open(UI_URL);
    const listLoaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await new LoginPage(page).signIn(username, password);
    const items = new ItemsPage(page);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    await listLoaded;
    const before = await items.items.count();
    const response = await items.add("   ");
    checkRequestPayload(response.request().postDataJSON(), { name: "   " });
    expect(response.status()).toBe(400);
    await expect(items.error).toBeVisible();
    await expect(items.error).toHaveText("name is required");
    await expect(items.items).toHaveCount(before);
  });
});
