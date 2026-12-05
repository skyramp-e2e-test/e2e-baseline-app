// Journey: sign in, add an item, see who is signed in, and sign out. Fitted from the Skyramp walk recordings.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { HomePage, ItemsPage, LoginPage, UI_URL } from "../support/pages";
import { credentials, uniqueName } from "../support/app-api";

// The app has no route to delete an item: the item this journey adds stays, named "journey-item-<time>-<random>".

test.use({ viewport: { width: 1280, height: 900 } });

test("a user signs in, adds an item, sees the blank-name refusal and signs out", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  const home = new HomePage(page);
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const name = uniqueName("journey-item");

  await test.step("1. the home page says nobody is signed in", async () => {
    await home.goto();
    await expect(home.heading()).toBeVisible();
    await expect.soft(home.userStatus()).toHaveText("You are not signed in.");
  });

  await test.step("2. a wrong password returns to the login page with the error", async () => {
    await home.loginLink().click();
    await expect(page).toHaveURL(`${UI_URL}/login`);
    await login.signIn(email, "wrong-password");
    await expect.soft(page).toHaveURL(`${UI_URL}/login?error=1`);
    await expect.soft(login.error()).toHaveText("Invalid email or password.");
  });

  await test.step("3. the right credentials land on the items page signed in", async () => {
    await login.signIn(email, password);
    await expect(page).toHaveURL(`${UI_URL}/items`);
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${email}`);
  });

  await test.step("4. a blank name is refused on the page", async () => {
    const before = await items.items().allTextContents();
    await items.nameInput().fill("   ");
    await items.addButton().click();
    await expect.soft(items.error()).toHaveText("name is required");
    await expect.soft(items.items()).toHaveText(before);
  });

  await test.step("5. a new item is listed, the input cleared and the error hidden", async () => {
    await items.nameInput().fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton().click();
    checkRequestPayload((await responsePromise).request().postDataJSON(), { name });
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.nameInput()).toHaveValue("");
    await expect.soft(items.error()).toBeHidden();
    await page.reload();
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${email}`);
  });

  await test.step("6. signing out lands on the home page signed out", async () => {
    await items.logout().click();
    await expect(page).toHaveURL(`${UI_URL}/`);
    await expect(home.userStatus()).toHaveText("You are not signed in.");
  });
});
