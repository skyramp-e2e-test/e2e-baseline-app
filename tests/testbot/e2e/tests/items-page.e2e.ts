// Journey: add an item from the items page. Recorded with the Skyramp walk helper, then strengthened.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { BASE_URL, deleteItemsNamed, listItems, uniqueName } from '../support/app-api';

const pageTimeout = 15000;
const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || BASE_URL;

test.use({ viewport: { width: 1280, height: 900 } });

test('adding an item from the items page lists it and a blank name is refused', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);

  const name = uniqueName('ui');
  try {
    await test.step('1. open Items from the nav', async () => {
      await page.goto(`${baseUrl}/`);
      await page.getByTestId('nav-items').click();
      await expect(page).toHaveURL(`${baseUrl}/items`);
      await expect.soft(page.getByRole('heading', { name: 'Items', level: 1 })).toHaveText('Items');
      await expect.soft(page.getByTestId('add-item-form')).toBeVisible();
    });

    await test.step('2. add an item through the form', async () => {
      const input = page.getByTestId('item-name-input');
      await input.fill(name);
      const responsePromise = page.waitForResponse(
        (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST',
      );
      await page.getByTestId('add-item-submit').click();
      const response = await responsePromise;
      checkRequestPayload(response.request().postDataJSON(), { name });
      await expect.soft(page.getByTestId('items-list').getByTestId('item').filter({ hasText: name })).toHaveText(name);
      await expect.soft(input).toHaveValue('');
    });

    await test.step('3. a blank name is refused', async () => {
      const itemsBefore = await page.getByTestId('items-list').getByTestId('item').count();
      await page.getByTestId('item-name-input').fill('   ');
      const responsePromise = page.waitForResponse(
        (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST',
      );
      await page.getByTestId('add-item-submit').click();
      const response = await responsePromise;
      checkRequestPayload(response.request().postDataJSON(), { name: '   ' });
      await expect.soft(page.getByTestId('item-error')).toBeVisible();
      await expect.soft(page.getByTestId('item-error')).toHaveText('name is required');
      await expect.soft(page.getByTestId('items-list').getByTestId('item')).toHaveCount(itemsBefore);
    });

    await test.step('outcome: the new item is listed and stored once', async () => {
      await expect(page.getByTestId('items-list').getByTestId('item').filter({ hasText: name })).toHaveText(name);
      const stored = (await listItems()).filter((i) => i.name === name);
      expect(stored).toHaveLength(1);
    });
  } finally {
    await deleteItemsNamed([name]);
  }
});
