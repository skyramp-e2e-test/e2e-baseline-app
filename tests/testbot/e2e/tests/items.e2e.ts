// Started from a Skyramp walk recording of the Items page, then given the checks each step expects.
// Covers requirements.csv AC1: adding an item with the Add item button shows it in the list.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", "http://localhost:3000");

test.use({
    viewport: { width: 1280, height: 900 },
});

// Items this file creates carry a "tbt<digits>" token, so they can be found (and removed) by name.
function uniqueItemName(): string {
    return `UI Item tbt${Date.now()}${String(Math.floor(Math.random() * 1000)).padStart(3, "0")}`;
}

// Types the name, clicks Add item and checks the request the page sends.
async function addItem(page: Page, name: string) {
    await page.getByTestId("item-name-input").fill(name);
    const responsePromise = page.waitForResponse(
        (response) => response.url().endsWith("/api/items") && response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    // Validate request payload
    checkRequestPayload(response.request().postDataJSON(), { name });
    return response;
}

test("typing a name and clicking Add item shows it in the items list without a reload", async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueItemName();

    await page.goto(`${baseUrl}/items`);
    // The list has loaded once the page's own GET /api/items has answered.
    await page.waitForLoadState("networkidle");

    const response = await addItem(page, name);
    expect(response.status()).toBe(201);

    const added = page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
    await expect(added).toHaveCount(1);
    await expect(added).toHaveText(name);
    await expect(page.getByTestId("item-name-input")).toHaveValue("");
    await expect(page.getByTestId("item-error")).toBeHidden();
    // Still the same page load: the item appeared without navigation.
    expect(page.url()).toBe(`${baseUrl}/items`);
});

test("user adds an item on the Items page and sees it in the list", async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueItemName();

    await test.step("1. open Items from the navigation", async () => {
        await page.goto(`${baseUrl}/`);
        await page.getByTestId("nav-items").click();
        await expect.soft(page).toHaveURL(`${baseUrl}/items`);
        await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Items");
    });

    await test.step("2. type a new item name and click Add item", async () => {
        await page.waitForLoadState("networkidle");
        const response = await addItem(page, name);
        expect.soft(response.status()).toBe(201);
        const added = page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
        await expect.soft(added).toHaveText(name);
        await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
        await expect.soft(page.getByTestId("item-error")).toBeHidden();
    });

    await test.step("outcome: the new item is listed on the Items page after a reload", async () => {
        await page.reload();
        const listed = page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
        await expect(listed).toHaveCount(1);
        await expect(listed).toHaveText(name);
    });
});
