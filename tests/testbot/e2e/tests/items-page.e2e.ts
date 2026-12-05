// Browser tests for the items, home and login pages.
// Started from a Skyramp walk recording (sign in, add an item); the request-body check is kept.
// The app has no route that deletes an item, so items added here stay; each has a run-unique name.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const pageTimeout = 15000;
const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", "http://localhost:3000");

test.use({ viewport: { width: 1280, height: 900 } });

test("adding an item through the form lists it and clears the input", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const name = `ui-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const expectedPayload1 = { name };

  await page.goto(`${baseUrl}/items`);
  await expect(page.getByTestId("add-item-form")).toBeVisible();
  await page.getByTestId("item-name-input").fill(name);
  const responsePromise0 = page.waitForResponse(
    (r: { url(): string; request(): { method(): string } }) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await page.getByTestId("add-item-submit").click();
  const response0 = await responsePromise0;
  checkRequestPayload(response0.request().postDataJSON(), expectedPayload1);
  expect(response0.status()).toBe(201);

  await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveCount(1);
  await expect(page.getByTestId("item-name-input")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();
  await expect(page).toHaveURL(`${baseUrl}/items`);
});
