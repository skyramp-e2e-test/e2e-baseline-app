// /items form (requirements.csv AC1, EWA-7 AC1).
// Started from a Skyramp walk recording of the add-item flow; the request-body check is kept.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const pageTimeout = 15000;

// Pages are served by the app itself.
const baseUrl = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_UI', 'http://localhost:3000');

test.use({
  viewport: { width: 1280, height: 900 },
});

// Names carry "tbe2e-" so .skyramp/cleanup/delete-test-items.sh can find them: the app has no delete route.
function uniqueName(prefix: string): string {
  return `${prefix} tbe2e-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** The list entry whose text is exactly this name. */
function listedItem(page: Page, name: string) {
  return page.getByTestId('items-list').getByTestId('item').filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function openItemsFromHome(page: Page): Promise<void> {
  await page.goto(`${baseUrl}/`);
  await page.getByTestId('nav-items').click();
  await expect(page).toHaveURL(/\/items$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Items' })).toHaveText('Items');
  await expect(page.getByTestId('add-item-form')).toBeVisible();
}

/** Types the name with its outer spaces, clicks Add item and checks the body the page sent. */
async function addItem(page: Page, typed: string): Promise<void> {
  await page.getByTestId('item-name-input').fill(typed);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST',
  );
  await page.getByTestId('add-item-submit').click();
  const response = await responsePromise;
  // Validate request payload
  checkRequestPayload(response.request().postDataJSON(), { name: typed });
}

test.describe('/items form', () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
  });

  test('journey: home nav to /items, submit a padded name, entry trimmed and kept after reload', async ({ page }) => {
    test.setTimeout(60000);
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName('Lamp');
    const typed = `  ${name}  `;

    await test.step('1. open Items from the nav on the home page', async () => {
      await openItemsFromHome(page);
    });

    await test.step('2. type a name with outer spaces and click Add item', async () => {
      await addItem(page, typed);
      await expect.soft(listedItem(page, name)).toHaveCount(1);
      await expect.soft(listedItem(page, name)).toHaveText(name);
      await expect.soft(page.getByTestId('item-name-input')).toHaveValue('');
      await expect.soft(page.getByTestId('item-error')).toBeHidden();
    });

    await test.step('3. reload the Items page', async () => {
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: 'Items' })).toHaveText('Items');
      await expect.soft(listedItem(page, name)).toHaveCount(1);
      await expect.soft(listedItem(page, name)).toHaveText(name);
    });
  });

  test('submitted entry appears trimmed without navigation, input cleared, no error', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName('Lamp');
    let navigated = false;
    await openItemsFromHome(page);
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) navigated = true;
    });

    await addItem(page, `  ${name}  `);

    await expect(listedItem(page, name)).toHaveCount(1);
    await expect(listedItem(page, name)).toHaveText(name);
    await expect(page.getByTestId('item-name-input')).toHaveValue('');
    await expect(page.getByTestId('item-error')).toBeHidden();
    expect(navigated).toBe(false);
  });

  test('submitted entry persists exactly once after reload', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName('Lamp');
    await openItemsFromHome(page);
    await addItem(page, `  ${name}  `);
    await expect(listedItem(page, name)).toHaveCount(1);

    await page.reload();

    await expect(page.getByRole('heading', { level: 1, name: 'Items' })).toHaveText('Items');
    await expect(listedItem(page, name)).toHaveCount(1);
    await expect(listedItem(page, name)).toHaveText(name);
  });
});
