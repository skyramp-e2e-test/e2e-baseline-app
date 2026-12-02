// Page objects for the sign-in and Items pages.
import { expect, type Locator, type Page } from "@playwright/test";
import { appUrl } from "./items-api";

export const uiUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || appUrl;

export function uiCredentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}

export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly submit: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByTestId("email-input");
    this.password = page.getByTestId("password-input");
    this.submit = page.getByTestId("login-submit");
  }

  async goto() {
    await this.page.goto(`${uiUrl}/login`);
  }

  async signIn(username: string, password: string) {
    await this.email.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }
}

export class ItemsPage {
  readonly userStatus: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly list: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.nameInput = page.getByTestId("item-name-input");
    this.addButton = page.getByTestId("add-item-submit");
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
  }

  async goto() {
    await this.page.goto(`${uiUrl}/items`);
  }

  item(name: string): Locator {
    return this.list.getByTestId("item").filter({ hasText: name });
  }

  // Types the name, clicks Add item and returns the POST /api/items it sent.
  async addItem(typed: string) {
    await this.nameInput.fill(typed);
    const responsePromise = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await this.addButton.click();
    return responsePromise;
  }

  // The item's text exactly as the list shows it, whitespace included.
  async expectItemTextExactly(name: string) {
    await expect(this.item(name)).toHaveCount(1);
    await expect.poll(() => this.item(name).textContent()).toBe(name);
  }
}
