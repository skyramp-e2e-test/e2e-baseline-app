// Recorded with the Skyramp walk helper (items-journey.spec.ts) and fitted to this package: sign in, add an item,
// see a blank item refused, sign out. The app has no route to delete an item, so the journey's item stays.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage, uniqueSuffix } from "@skyramp/skyramp";
import { UI_URL, credentials } from "../support/app-api";

const isItemPost = (r: { url(): string; request(): { method(): string } }) =>
  r.url().endsWith("/api/items") && r.request().method() === "POST";

test("sign in, add an item, see a blank item refused, and sign out", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  const name = uniqueSuffix("journey");
  const items = page.getByTestId("items-list").getByTestId("item");

  await test.step("1. sign in through the login form", async () => {
    await page.goto(`${UI_URL}/login`);
    await page.getByTestId("email-input").fill(email);
    await page.getByTestId("password-input").fill(password);
    await page.getByTestId("login-submit").click();
    await expect.soft(page).toHaveURL(`${UI_URL}/items`);
  });

  await test.step("2. the Items page shows who is signed in", async () => {
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  let countAfterAdd = 0;
  await test.step("3. add an item: it is listed and the input is cleared", async () => {
    await page.getByTestId("item-name-input").fill(name);
    const responsePromise = page.waitForResponse(isItemPost);
    await page.getByTestId("add-item-submit").click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect.soft(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText([name]);
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    countAfterAdd = await items.count();
  });

  await test.step("4. a blank name is refused with the server's message", async () => {
    await page.getByTestId("item-name-input").fill("   ");
    const responsePromise = page.waitForResponse(isItemPost);
    await page.getByTestId("add-item-submit").click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: "   " });
    expect.soft(response.status()).toBe(400);
    await expect.soft(page.getByTestId("item-error")).toBeVisible();
    await expect.soft(page.getByTestId("item-error")).toHaveText("name is required");
    await expect.soft(items).toHaveCount(countAfterAdd);
  });

  await test.step("5. sign out returns home, signed out", async () => {
    await page.getByTestId("logout-button").click();
    await expect.soft(page).toHaveURL(`${UI_URL}/`);
    await expect.soft(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  });

  await test.step("outcome persists: the item is still listed after a reload and the user stays signed out", async () => {
    await page.getByTestId("nav-items").click();
    await page.reload();
    await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText([name]);
    await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  });
});
