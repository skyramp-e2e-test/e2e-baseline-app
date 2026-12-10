// Recorded with the Skyramp walk helper, then strengthened.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage, uniqueSuffix } from "@skyramp/skyramp";
import { serviceUrl, testUser } from "../support/app-env";

const baseUrl = serviceUrl("SKYRAMP_TEST_SERVICE_URL_UI");
const apiUrl = serviceUrl("SKYRAMP_TEST_SERVICE_URL_APP");

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
});

test("a refused sign-in shows the error on the login page", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await page.goto(`${baseUrl}/login`);
  await expect(page.getByTestId("login-error")).toBeHidden();
  await page.getByTestId("email-input").fill(testUser().email);
  await page.getByTestId("password-input").fill("wrong");
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(`${baseUrl}/login?error=1`);
  await expect(page.getByTestId("login-error")).toBeVisible();
  await expect(page.getByTestId("login-error")).toHaveText("Invalid email or password.");
});

test("the items page lists stored items in the API's order", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const first = uniqueSuffix("listed-a");
  const second = uniqueSuffix("listed-b");
  for (const name of [first, second]) {
    const response = await request.post(`${apiUrl}/api/items`, { data: { name } });
    expect(response.status()).toBe(201);
  }
  await page.goto(`${baseUrl}/items`);
  const items = page.getByTestId("items-list").getByTestId("item");
  await expect(items.filter({ hasText: first })).toHaveText(first);
  await expect(items.filter({ hasText: second })).toHaveText(second);
  const names = await items.allTextContents();
  expect(names.indexOf(first)).toBeLessThan(names.indexOf(second));
});

test("adding an item through the form shows it and keeps it after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueSuffix("ui");
  await page.goto(`${baseUrl}/items`);
  await page.getByTestId("item-name-input").fill(name);
  const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  await page.getByTestId("add-item-submit").click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);

  const added = page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
  await expect(added).toHaveText(name);
  await expect(page.getByTestId("item-name-input")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();

  await page.reload();
  await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText(name);
});

test("a blank item name is refused with an error on the items page", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  // The list loads from the API: wait for that load before counting.
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${baseUrl}/items`);
  const before = (await (await loaded).json()).length;
  const items = page.getByTestId("items-list").getByTestId("item");
  await expect(items).toHaveCount(before);
  await page.getByTestId("item-name-input").fill("   ");
  const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  await page.getByTestId("add-item-submit").click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name: "   " });
  await expect(page.getByTestId("item-error")).toBeVisible();
  await expect(page.getByTestId("item-error")).toHaveText("name is required");
  await expect(items).toHaveCount(before);
});

test("the home page shows whether you are signed in", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = testUser();
  await page.goto(`${baseUrl}/`);
  await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  await page.getByTestId("nav-login").click();
  await page.getByTestId("email-input").fill(email);
  await page.getByTestId("password-input").fill(password);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await page.goto(`${baseUrl}/`);
  await expect(page.getByTestId("user-status")).toHaveText("Signed in as test@example.com");
});
