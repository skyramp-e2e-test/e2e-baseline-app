// Page object for the Items page (/items).
import type { Locator, Page } from "@playwright/test";
import { uiUrl } from "./items-data";

export class ItemsPage {
  readonly heading: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly list: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole("heading", { level: 1 });
    this.nameInput = page.getByTestId("item-name-input");
    this.addButton = page.getByTestId("add-item-submit");
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
  }

  async open() {
    await this.page.goto(`${uiUrl}/items`);
  }

  /** The list entry whose text contains `name`; names the tests use are unique, so it is that item or none. */
  item(name: string): Locator {
    return this.list.getByTestId("item").filter({ hasText: name });
  }

  /** Types `name` into New item and clicks Add item; resolves with the POST /api/items it sent. */
  async add(name: string) {
    await this.nameInput.fill(name);
    const responsePromise = this.page.waitForResponse(
      (response) => response.url().endsWith("/api/items") && response.request().method() === "POST",
    );
    await this.addButton.click();
    return responsePromise;
  }
}
