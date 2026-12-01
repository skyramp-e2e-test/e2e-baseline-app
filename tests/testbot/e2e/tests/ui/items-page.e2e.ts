// Items page: adding an item with the Add item button (requirements.csv AC1).
// The app has no route that deletes an item, so the items these tests add stay; each has a run-unique name.
import { test, expect, checkRequestPayload, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { ItemsPage } from '../../pages/items-page';

const baseUrl = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_UI', 'http://localhost:3000');

const unique = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

test.use({ viewport: { width: 1280, height: 900 } });

test.describe('Items page Add item', () => {
    test('shows the typed name in the list without a reload', async ({ page }) => {
        page = newSkyrampPlaywrightPage(page);
        const items = new ItemsPage(page);
        const name = unique('ui-add');

        await page.goto(`${baseUrl}/`);
        await items.navItems.click();
        await expect(items.heading).toBeVisible();

        await items.nameInput.fill(name);
        const response = await items.submit();
        checkRequestPayload(response.request().postDataJSON(), { name });
        expect(response.status()).toBe(201);

        await expect(items.item(name)).toHaveCount(1);
        await expect(items.nameInput).toHaveValue('');
        await expect(items.error).toBeHidden();
    });

    test('still lists the added item after the page is reloaded', async ({ page }) => {
        page = newSkyrampPlaywrightPage(page);
        const items = new ItemsPage(page);
        const name = unique('ui-reload');

        await page.goto(`${baseUrl}/items`);
        await items.nameInput.fill(name);
        const response = await items.submit();
        checkRequestPayload(response.request().postDataJSON(), { name });
        await expect(items.item(name)).toHaveCount(1);

        await page.reload();
        await expect(items.heading).toBeVisible();
        await expect(items.item(name)).toHaveCount(1);
    });
});
