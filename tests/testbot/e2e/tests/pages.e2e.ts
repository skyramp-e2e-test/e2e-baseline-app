// The home, login and items pages.
import { test, expect, Page } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { randomUUID } from "crypto";
import { UI_URL, signInThroughPage, testUser } from "../support/app-session";

const postItem = (page: Page) =>
  page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");

test("the login page shows the error only after a failed sign-in", async ({ page: rawPage }) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  await page.goto(`${UI_URL}/login`);
  await expect(page.getByTestId("login-error")).toBeHidden();
  await page.getByTestId("email-input").fill(testUser().email);
  await page.getByTestId("password-input").fill("wrong");
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(`${UI_URL}/login?error=1`);
  await expect(page.getByTestId("login-error")).toBeVisible();
  await expect(page.getByTestId("login-error")).toHaveText("Invalid email or password.");
});

test("signing in through the page lands on the items page", async ({ page: rawPage }) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  await signInThroughPage(page);
  await expect(page).toHaveURL(`${UI_URL}/items`);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${testUser().email}`);
});

test("adding an item shows it without a reload and keeps it after one", async ({ page: rawPage }) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  const name = `ui-${randomUUID()}`;
  await page.goto(`${UI_URL}/items`);
  await page.getByTestId("item-name-input").fill(name);
  const response = postItem(page);
  await page.getByTestId("add-item-submit").click();
  checkRequestPayload((await response).request().postDataJSON(), { name });
  const added = page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
  await expect(added).toHaveCount(1);
  await expect(added).toHaveText(name);
  await expect(page.getByTestId("item-name-input")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();
  await page.reload();
  await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveCount(1);
});

test("a whitespace-only name on the items page shows the server error", async ({ page: rawPage }) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  const listLoaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${UI_URL}/items`);
  const items = page.getByTestId("items-list").getByTestId("item");
  await listLoaded;
  await expect(items).toHaveCount((await (await listLoaded).json()).length);
  const before = await items.count();
  await page.getByTestId("item-name-input").fill("   ");
  const response = postItem(page);
  await page.getByTestId("add-item-submit").click();
  const res = await response;
  checkRequestPayload(res.request().postDataJSON(), { name: "   " });
  expect(res.status()).toBe(400);
  await expect(page.getByTestId("item-error")).toBeVisible();
  await expect(page.getByTestId("item-error")).toHaveText("name is required");
  await expect(items).toHaveCount(before);
});

test("the home page shows the sign-in status", async ({ page: rawPage }) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  await page.goto(`${UI_URL}/`);
  await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
  await signInThroughPage(page);
  await page.goto(`${UI_URL}/`);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${testUser().email}`);
});

test("the Sign out button on the items page signs the user out", async ({ page: rawPage }) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  await signInThroughPage(page);
  await page.getByTestId("logout-button").click();
  await expect(page).toHaveURL(`${UI_URL}/`);
  await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
});
