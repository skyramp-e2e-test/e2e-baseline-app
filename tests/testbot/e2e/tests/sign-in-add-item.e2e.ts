// User journey: sign in, add an item, sign out. Recorded with the Skyramp walk helper and fitted to the
// shared page locators. The item it adds is named "testbot journey item <uuid>"; the app has no delete route.
import { randomUUID } from 'crypto';
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { UI_URL, addItem, appPages, requireCredentials, submitLogin } from '../support/app-pages';

test('sign in, add an item, sign out', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = requireCredentials();
  const p = appPages(page);
  const name = `testbot journey item ${randomUUID()}`;

  await test.step('1. open the home page signed out', async () => {
    await page.goto(`${UI_URL}/`);
    await expect(page).toHaveTitle('Home - E2E Baseline App');
    await expect(p.userStatus).toHaveText('You are not signed in.');
  });

  await test.step('2. a wrong password shows the login error', async () => {
    await p.navLogin.click();
    await expect(page).toHaveURL(`${UI_URL}/login`);
    await submitLogin(page, email, 'wrong');
    await expect(page).toHaveURL(`${UI_URL}/login?error=1`);
    await expect(p.loginError).toBeVisible();
    await expect(p.loginError).toHaveText('Invalid email or password.');
  });

  await test.step('3. the right password lands on Items signed in', async () => {
    await submitLogin(page, email, password);
    await expect(page).toHaveURL(`${UI_URL}/items`);
    await expect(p.userStatus).toHaveText(`Signed in as ${email}`);
  });

  let countBefore = 0;
  await test.step('4. a blank name shows the server refusal', async () => {
    await expect(p.itemsList).toBeVisible();
    countBefore = await p.items.count();
    const response = await addItem(page, '   ');
    checkRequestPayload(response.request().postDataJSON(), { name: '   ' });
    expect.soft(response.status()).toBe(400);
    await expect.soft(p.itemError).toBeVisible();
    await expect.soft(p.itemError).toHaveText('name is required');
    await expect.soft(p.items).toHaveCount(countBefore);
  });

  await test.step('5. a unique name is added to the list', async () => {
    const response = await addItem(page, name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(p.item(name)).toHaveCount(1);
    await expect.soft(p.item(name)).toHaveText(name);
    await expect.soft(p.itemNameInput).toHaveValue('');
    await expect.soft(p.itemError).toBeHidden();
  });

  await test.step('6. sign out returns home signed out', async () => {
    await p.logoutButton.click();
    await expect(page).toHaveURL(`${UI_URL}/`);
    await expect(p.userStatus).toHaveText('You are not signed in.');
  });

  await test.step('outcome: the added item is still listed after a reload', async () => {
    const res = await page.request.get(`${UI_URL}/api/items`);
    const items: Array<{ name: string }> = await res.json();
    expect(items.filter((i) => i.name === name)).toHaveLength(1);
    expect((await page.request.get(`${UI_URL}/api/me`)).status()).toBe(401);
  });
});
