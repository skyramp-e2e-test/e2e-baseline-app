// Browser journey: a wrong password is refused, then the user signs in and adds an item on /items.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { randomUUID } from "crypto";

const pageTimeout = 15000;
const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000");

test.use({ viewport: { width: 1280, height: 900 } });

test("signs in after a refused password and adds an item", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);

  const email = process.env.SKYRAMP_UI_USERNAME;
  const loginPassword = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !loginPassword) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in with them");
  }
  const itemName = `journey-item-${randomUUID()}`;
  const expectedPayload1 = { name: itemName };

  await test.step("1. wrong password on /login shows the error", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-login").click();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect.soft(page).toHaveURL(`${baseUrl}/login?error=1`);
    await expect.soft(page.getByTestId("login-error")).toBeVisible();
    await expect.soft(page.getByTestId("login-error")).toHaveText("Invalid email or password.");
  });

  await test.step("2. right password lands on /items signed in", async () => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(loginPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. adding an item shows it in the list without a reload", async () => {
    await page.getByTestId("item-name-input").fill(itemName);
    const responsePromise0 = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Add item" }).click();
    const response0 = await responsePromise0;
    checkRequestPayload(response0.request().postDataJSON(), expectedPayload1);
    expect.soft(response0.status()).toBe(201);
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("items-list").getByRole("listitem").filter({ hasText: itemName })).toHaveText(itemName);
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
  });
});
