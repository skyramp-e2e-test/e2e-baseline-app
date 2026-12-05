// Journey: sign in, add an item, try a blank one, and sign out.
import { test, expect, Page } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { randomUUID } from "crypto";
import { UI_URL, testUser } from "../support/app-session";

const postItem = (page: Page) =>
  page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");

test("sign in, add an item, refuse a blank one and sign out", async ({ page: rawPage }) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  const { email, password } = testUser();
  const name = `ui-${randomUUID()}`;
  const items = page.getByTestId("items-list").getByTestId("item");

  await test.step("1. sign in on /login", async () => {
    await page.goto(`${UI_URL}/login`);
    await page.getByTestId("email-input").fill(email);
    await page.getByTestId("password-input").fill(password);
    await page.getByTestId("login-submit").click();
    await expect.soft(page).toHaveURL(`${UI_URL}/items`);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add an item", async () => {
    await page.getByTestId("item-name-input").fill(name);
    const response = postItem(page);
    await page.getByTestId("add-item-submit").click();
    const res = await response;
    checkRequestPayload(res.request().postDataJSON(), { name });
    expect.soft(res.status()).toBe(201);
    await expect.soft(items.filter({ hasText: name })).toHaveCount(1);
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("3. a blank name is refused", async () => {
    const before = await items.count();
    await page.getByTestId("item-name-input").fill("   ");
    const response = postItem(page);
    await page.getByTestId("add-item-submit").click();
    const res = await response;
    checkRequestPayload(res.request().postDataJSON(), { name: "   " });
    await expect.soft(page.getByTestId("item-error")).toBeVisible();
    await expect.soft(page.getByTestId("item-error")).toHaveText("name is required");
    await expect.soft(items).toHaveCount(before);
  });

  await test.step("4. sign out", async () => {
    await page.getByTestId("logout-button").click();
    await expect.soft(page).toHaveURL(`${UI_URL}/`);
    await expect.soft(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  });

  await test.step("outcome: the new item is still listed after a reload, signed out", async () => {
    await page.getByTestId("nav-items").click();
    await expect(page).toHaveURL(`${UI_URL}/items`);
    await page.reload();
    await expect(items.filter({ hasText: name })).toHaveCount(1);
    await expect(items.filter({ hasText: /^\s*$/ })).toHaveCount(0);
    await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  });
});
