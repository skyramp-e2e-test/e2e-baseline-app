// Items page tests (requirements.csv AC1).
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { uniqueName } from "../support/items-api";

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || "http://localhost:3000";

test.use({ viewport: { width: 1280, height: 900 } });

test("new entry is listed right after submitting and after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName("testbot-ui");

  // The list has loaded before the new item is added, so the page's first load cannot be what shows the name.
  const listLoaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${baseUrl}/items`);
  await listLoaded;
  await expect(page.getByRole("heading", { name: "Items" })).toBeVisible();
  const list = page.getByTestId("items-list");

  await page.getByTestId("item-name-input").fill(name);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST"
  );
  await page.getByTestId("add-item-submit").click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);

  await expect(list.getByTestId("item").filter({ hasText: name })).toHaveText(name);
  await expect(list.getByTestId("item").filter({ hasText: name })).toHaveCount(1);
  await expect(page.getByTestId("item-name-input")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();

  await page.reload();
  await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText(name);
});

test("user goes from home to the Items page, submits a new entry and finds it listed", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName("testbot-ui");

  await test.step("1. open the Items page from the nav", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-items").click();
    await expect.soft(page).toHaveURL(/\/items$/);
    await expect.soft(page.getByRole("heading", { name: "Items" })).toBeVisible();
    await expect.soft(page.getByTestId("add-item-form")).toBeVisible();
  });

  await test.step("2. type a name and click Add item", async () => {
    await page.getByTestId("item-name-input").fill(name);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST"
    );
    await page.getByTestId("add-item-submit").click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect.soft(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText(name);
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("3. reload the page", async () => {
    await page.reload();
    await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText(name);
  });
});
