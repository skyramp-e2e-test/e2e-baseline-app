// Journey: from the home page, add an item on the Items page and see it listed, also after a reload
// (requirements.csv AC1, EWA-7 AC1). The app has no route that deletes an item, so the item added stays.
import { test, expect, checkRequestPayload, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { ItemsPage } from '../../pages/items-page';

const baseUrl = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_UI', 'http://localhost:3000');

test.use({ viewport: { width: 1280, height: 900 } });

test('add an item on the Items page and see its trimmed name listed', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `journey-item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    await test.step('1. open the Items page from the nav', async () => {
        await page.goto(`${baseUrl}/`);
        await items.navItems.click();
        await expect.soft(page).toHaveURL(/\/items$/);
        await expect(items.heading).toBeVisible();
    });

    await test.step('2. add a name surrounded by spaces', async () => {
        await items.nameInput.fill(`  ${name}  `);
        const response = await items.submit();
        checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
        await expect.soft(items.item(name)).toHaveCount(1);
        // hasText and toHaveText normalise whitespace: read the entry's raw text to see the spaces are gone.
        expect.soft(await items.item(name).textContent()).toBe(name);
        await expect.soft(items.nameInput).toHaveValue('');
        await expect.soft(items.error).toBeHidden();
    });

    await test.step('3. reload and still see the added name', async () => {
        await page.reload();
        await expect(items.heading).toBeVisible();
        await expect(items.item(name)).toHaveCount(1);
    });
});
