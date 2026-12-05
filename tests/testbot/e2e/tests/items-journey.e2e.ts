// Recorded with the Skyramp walk helper, then fitted to the login and items page objects.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { UI_URL, uniqueName } from "../support/app-api";
import { ItemsPage, LoginPage, uiCredentials } from "../support/pages";

test("sign in, add an item, see the blank-name error and sign out", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiCredentials();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const name = uniqueName("journey-item");

  await test.step("1. wrong password shows the login error", async () => {
    await login.open(UI_URL);
    await login.signIn(username, "not-the-password");
    await expect.soft(page).toHaveURL(`${UI_URL}/login?error=1`);
    await expect.soft(login.error).toHaveText("Invalid email or password.");
  });

  await test.step("2. right password lands on Items showing the user", async () => {
    await login.signIn(username, password);
    await expect.soft(page).toHaveURL(`${UI_URL}/items`);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. adding an item lists it and clears the input", async () => {
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. a blank name shows the error and adds nothing", async () => {
    const before = await items.items.count();
    const response = await items.add("   ");
    checkRequestPayload(response.request().postDataJSON(), { name: "   " });
    await expect.soft(items.error).toHaveText("name is required");
    await expect.soft(items.items).toHaveCount(before);
  });

  await test.step("5. signing out lands on home, signed out", async () => {
    await items.logout.click();
    await expect.soft(page).toHaveURL(`${UI_URL}/`);
    // The item stays listed after signing out: open Items from the nav bar.
    await page.getByTestId("nav-items").click();
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.userStatus).toHaveText("You are not signed in.");
    // Back home, and the signed-out state holds after a reload.
    await page.getByTestId("nav-home").click();
    await page.reload();
    await expect(page).toHaveURL(`${UI_URL}/`);
    await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  });
});
