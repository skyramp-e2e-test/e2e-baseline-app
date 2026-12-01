// Page object for the Items page (/items) and the nav link that reaches it.
import type { Locator, Page, Response } from '@playwright/test';

export class ItemsPage {
    readonly navItems: Locator;
    readonly heading: Locator;
    readonly nameInput: Locator;
    readonly addButton: Locator;
    readonly error: Locator;
    readonly list: Locator;

    constructor(readonly page: Page) {
        this.navItems = page.getByTestId('nav-items');
        this.heading = page.getByRole('heading', { name: 'Items', level: 1 });
        this.nameInput = page.getByTestId('item-name-input');
        this.addButton = page.getByTestId('add-item-submit');
        this.error = page.getByTestId('item-error');
        this.list = page.getByTestId('items-list');
    }

    /** The list entry whose text is exactly `name`. */
    item(name: string): Locator {
        return this.list.getByTestId('item').filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
    }

    /** Clicks Add item and returns the POST /api/items response it causes. */
    async submit(): Promise<Response> {
        const response = this.page.waitForResponse(
            (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST',
        );
        await this.addButton.click();
        return response;
    }
}

function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
