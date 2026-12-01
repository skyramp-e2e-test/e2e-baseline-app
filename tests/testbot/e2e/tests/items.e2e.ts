// Items page: adding an item lists it (requirements.csv AC1), under its trimmed name (EWA-7 AC1).
// Drafted from a Skyramp walk; the request-body checks are the walk's.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { listItems, uniqueName } from "../support/items-api";

const pagesUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

test.use({ viewport: { width: 1280, height: 900 } });

/** Types a name into New item, clicks Add item and checks the POST it sends carries the name as typed. */
async function addThroughForm(page: Page, typed: string) {
  await page.getByTestId("item-name-input").fill(typed);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await page.getByTestId("add-item-submit").click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name: typed });
  return response;
}

test("a name typed with surrounding spaces is saved and listed trimmed", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName("ui-trim");
  await page.goto(`${pagesUrl}/items`);
  await expect(page.getByTestId("add-item-form")).toBeVisible();

  const response = await addThroughForm(page, `  ${name}  `);
  expect(response.status()).toBe(201);

  const listed = page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
  await expect(listed).toHaveCount(1);
  await expect(listed).toHaveText(name);
  expect(await listed.textContent()).toBe(name);

  const stored = (await listItems(request)).filter((i) => i.name.includes(name));
  expect(stored.map((i) => i.name)).toEqual([name]);
});

test("a new item added with Add item appears in the list without a reload and stays after one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName("csv");
  // Wait for the first load of the list before counting it.
  const firstLoad = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${pagesUrl}/items`);
  await firstLoad;
  const items = page.getByTestId("items-list").getByTestId("item");
  const before = await items.count();

  await addThroughForm(page, name);

  const listed = items.filter({ hasText: name });
  await expect(listed).toHaveCount(1);
  await expect(listed).toHaveText(name);
  await expect(items).toHaveCount(before + 1);
  await expect(page.getByTestId("item-name-input")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();

  await page.reload();
  await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText(name);
});

test("user adds an item with padded name on the Items page and sees it listed trimmed, also after reload", async ({
  page,
  request,
}) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName("journey");

  await test.step("1. open the Items page from the nav", async () => {
    await page.goto(`${pagesUrl}/`);
    await page.getByTestId("nav-items").click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(page.getByRole("heading", { name: "Items" })).toBeVisible();
    await expect(page.getByTestId("add-item-form")).toBeVisible();
    await expect(page.getByTestId("items-list")).toBeAttached();
  });

  await test.step("2. add an item with spaces around its name", async () => {
    await addThroughForm(page, `  ${name}  `);
    const listed = page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
    await expect.soft(listed).toHaveText(name);
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("3. reload the page and see the item still listed trimmed", async () => {
    await page.reload();
    const listed = page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
    await expect(listed).toHaveCount(1);
    expect(await listed.textContent()).toBe(name);
    await expect(page.getByTestId("item-error")).toBeHidden();
    const stored = (await listItems(request)).filter((i) => i.name.includes(name));
    expect(stored.map((i) => i.name)).toEqual([name]);
  });
});
