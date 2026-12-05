// Browser tests for the Login, Items and Home pages. Recorded with the Skyramp walk helper and fitted to the
// shared page locators. Items they add are named "testbot ui item <uuid>"; the app has no delete route.
import { randomUUID } from 'crypto';
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { UI_URL, addItem, appPages, requireCredentials, submitLogin } from '../support/app-pages';

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
});

test('the login page shows the error after a failed sign-in', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email } = requireCredentials();
  const p = appPages(page);
  await page.goto(`${UI_URL}/login`);
  await expect(p.loginError).toBeHidden();
  await submitLogin(page, email, 'wrong');
  await expect(page).toHaveURL(`${UI_URL}/login?error=1`);
  await expect(p.loginError).toBeVisible();
  await expect(p.loginError).toHaveText('Invalid email or password.');
});

test('adding an item on the Items page shows it in the list without a reload', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = requireCredentials();
  const p = appPages(page);
  const name = `testbot ui item ${randomUUID()}`;
  await page.goto(`${UI_URL}/login`);
  await submitLogin(page, email, password);
  await expect(page).toHaveURL(`${UI_URL}/items`);
  let navigated = false;
  page.on('framenavigated', () => { navigated = true; });
  const response = await addItem(page, name);
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);
  await expect(p.item(name)).toHaveCount(1);
  await expect(p.item(name)).toHaveText(name);
  await expect(p.itemNameInput).toHaveValue('');
  await expect(p.itemError).toBeHidden();
  expect(navigated).toBe(false);
});

test('a whitespace-only name on the Items page shows the server refusal', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = requireCredentials();
  const p = appPages(page);
  await page.goto(`${UI_URL}/login`);
  await submitLogin(page, email, password);
  await expect(page).toHaveURL(`${UI_URL}/items`);
  const listed = await (await page.request.get(`${UI_URL}/api/items`)).json();
  await expect(p.items).toHaveCount(listed.length);
  const response = await addItem(page, '   ');
  checkRequestPayload(response.request().postDataJSON(), { name: '   ' });
  await expect(p.itemError).toBeVisible();
  await expect(p.itemError).toHaveText('name is required');
  await expect(p.items).toHaveCount(listed.length);
});

test('the Home page shows sign-in status before sign-in, after it and after sign out', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = requireCredentials();
  const p = appPages(page);
  await page.goto(`${UI_URL}/`);
  await expect(p.userStatus).toHaveText('You are not signed in.');
  await page.goto(`${UI_URL}/login`);
  await submitLogin(page, email, password);
  await expect(page).toHaveURL(`${UI_URL}/items`);
  await page.goto(`${UI_URL}/`);
  await expect(p.userStatus).toHaveText(`Signed in as ${email}`);
  await page.goto(`${UI_URL}/items`);
  await p.logoutButton.click();
  await expect(page).toHaveURL(`${UI_URL}/`);
  await expect(p.userStatus).toHaveText('You are not signed in.');
});
