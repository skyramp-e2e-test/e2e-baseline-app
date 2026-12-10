// User journey: sign in, add an item, sign out. Steps recorded with the Skyramp walk helper, then strengthened.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage, uniqueSuffix } from "@skyramp/skyramp";
import { serviceUrl, testUser } from "../support/app-env";

const baseUrl = serviceUrl("SKYRAMP_TEST_SERVICE_URL_UI");

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item, sign out", async ({ page }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = testUser();
  const name = uniqueSuffix("journey");
  const status = page.getByTestId("user-status");
  const items = page.getByTestId("items-list").getByTestId("item");

  await test.step("1. open the home page and go to Login", async () => {
    await page.goto(`${baseUrl}/`);
    await expect.soft(page).toHaveTitle("Home - E2E Baseline App");
    await expect.soft(status).toHaveText("You are not signed in.");
    await page.getByTestId("nav-login").click();
    await expect.soft(page).toHaveURL(`${baseUrl}/login`);
  });

  await test.step("2. a wrong password shows the error", async () => {
    await page.getByTestId("email-input").fill(email);
    await page.getByTestId("password-input").fill("wrong");
    await page.getByTestId("login-submit").click();
    await expect.soft(page).toHaveURL(`${baseUrl}/login?error=1`);
    await expect.soft(page.getByTestId("login-error")).toBeVisible();
    await expect.soft(page.getByTestId("login-error")).toHaveText("Invalid email or password.");
  });

  await test.step("3. the right password signs in", async () => {
    await page.getByTestId("email-input").fill(email);
    await page.getByTestId("password-input").fill(password);
    await page.getByTestId("login-submit").click();
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(status).toHaveText("Signed in as test@example.com");
  });

  await test.step("4. add an item", async () => {
    await page.getByTestId("item-name-input").fill(name);
    const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByTestId("add-item-submit").click();
    checkRequestPayload((await posted).request().postDataJSON(), { name });
    await expect.soft(items.filter({ hasText: name })).toHaveText(name);
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("5. a blank name is refused", async () => {
    const count = await items.count();
    await page.getByTestId("item-name-input").fill("   ");
    const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByTestId("add-item-submit").click();
    checkRequestPayload((await posted).request().postDataJSON(), { name: "   " });
    await expect.soft(page.getByTestId("item-error")).toBeVisible();
    await expect.soft(page.getByTestId("item-error")).toHaveText("name is required");
    await expect.soft(items).toHaveCount(count);
  });

  await test.step("6. the item is still listed after a reload", async () => {
    await page.reload();
    await expect.soft(items.filter({ hasText: name })).toHaveText(name);
    await expect.soft(status).toHaveText("Signed in as test@example.com");
  });

  await test.step("7. sign out", async () => {
    await page.getByTestId("logout-button").click();
    await expect(page).toHaveURL(`${baseUrl}/`);
    await expect(status).toHaveText("You are not signed in.");
  });
});
