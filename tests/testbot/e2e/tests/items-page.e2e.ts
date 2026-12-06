// Browser journeys of the sign-in and items pages.
// Recorded with the Skyramp walk helper, then strengthened.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { randomUUID } from "crypto";

const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", "http://localhost:3000");

function loginEnv(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item, and see a blank name refused", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = loginEnv();
  const name = `j1-${randomUUID()}`;

  await test.step("1. sign in on /login", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByTestId("email-input").fill(email);
    await page.getByTestId("password-input").fill(password);
    await page.getByTestId("login-submit").click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add an item", async () => {
    await page.getByTestId("item-name-input").fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByTestId("add-item-submit").click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText(name);
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
  });

  await test.step("the added item persists after reload", async () => {
    await page.reload();
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText(name);
  });

  await test.step("3. a blank name is refused", async () => {
    const items = page.getByTestId("items-list").getByTestId("item");
    const before = await items.count();
    await page.getByTestId("item-name-input").fill("   ");
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByTestId("add-item-submit").click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: "   " });
    await expect.soft(page.getByTestId("item-error")).toBeVisible();
    await expect.soft(page.getByTestId("item-error")).toHaveText("name is required");
    await expect.soft(items).toHaveCount(before);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText(name);
  });
});

test("sign in with a wrong password shows the error and sets no session", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email } = loginEnv();

  await test.step("1. sign in with a wrong password", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByTestId("email-input").fill(email);
    await page.getByTestId("password-input").fill("wrong-password");
    await page.getByTestId("login-submit").click();
    await expect.soft(page).toHaveURL(`${baseUrl}/login?error=1`);
    const me = await page.request.get(`${baseUrl}/api/me`);
    expect.soft(me.status()).toBe(401);
  });

  await test.step("2. read the error", async () => {
    await expect(page.getByTestId("login-error")).toBeVisible();
    await expect(page.getByTestId("login-error")).toHaveText("Invalid email or password.");
  });
});
