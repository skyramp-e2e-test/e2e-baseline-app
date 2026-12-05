// Browser journey: sign in through the login page and add an item on the Items page
// (recorded with the Skyramp walk helper, then fitted).
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { randomUUID } from 'crypto';

const pageTimeout = 15000;

const baseUrl = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_UI', 'http://localhost:3000');

test.use({
    viewport: { width: 1280, height: 900 },
});

test('signs in and adds an item, and a blank name shows the server error', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);

    const loginPassword = process.env.SKYRAMP_UI_PASSWORD;
    if (!loginPassword) throw new Error('SKYRAMP_UI_PASSWORD is not set: this test signs in with it');
    const itemName = `ui-item-${randomUUID()}`;
    const itemsList = page.getByTestId('items-list');
    const nameInput = page.getByTestId('item-name-input');
    const isAddItem = (r: { url(): string; request(): { method(): string } }) =>
        r.url().endsWith('/api/items') && r.request().method() === 'POST';

    await test.step('1. home: open the login page from the nav', async () => {
        await page.goto(`${baseUrl}/`);
        await page.getByTestId('nav-login').click();
        await expect.soft(page.getByTestId('login-form')).toBeVisible();
    });

    await test.step('2. login: sign in as test@example.com', async () => {
        await page.getByTestId('email-input').fill('test@example.com');
        await page.getByTestId('password-input').fill(loginPassword);
        await page.getByTestId('login-submit').click();
        await expect.soft(page).toHaveURL(`${baseUrl}/items`);
        await expect.soft(page.getByTestId('user-status')).toHaveText('Signed in as test@example.com');
    });

    await test.step('3. items: add an item', async () => {
        await nameInput.fill(itemName);
        const responsePromise = page.waitForResponse(isAddItem);
        await page.getByTestId('add-item-submit').click();
        const response = await responsePromise;
        // Validate request payload
        checkRequestPayload(response.request().postDataJSON(), { name: itemName });
        expect.soft(response.status(), 'POST /api/items status').toBe(201);
        await expect.soft(itemsList.getByTestId('item').filter({ hasText: itemName })).toHaveText(itemName);
        await expect.soft(nameInput).toHaveValue('');
    });

    await test.step('4. items: a whitespace-only name shows the server error', async () => {
        await nameInput.fill('   ');
        const responsePromise = page.waitForResponse(isAddItem);
        await page.getByTestId('add-item-submit').click();
        const response = await responsePromise;
        checkRequestPayload(response.request().postDataJSON(), { name: '   ' });
        expect.soft(response.status(), 'POST /api/items status').toBe(400);
        await expect.soft(page.getByTestId('item-error')).toBeVisible();
        await expect.soft(page.getByTestId('item-error')).toHaveText('name is required');
    });

    await test.step('outcome: the page shows the email, the new item and the refusal', async () => {
        await expect(page.getByTestId('user-status')).toHaveText('Signed in as test@example.com');
        await expect(itemsList.getByTestId('item').filter({ hasText: itemName })).toHaveCount(1);
        await expect(page.getByTestId('item-error')).toHaveText('name is required');
    });
});
