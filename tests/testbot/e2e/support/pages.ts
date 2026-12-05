// Page objects for the app's login, items and home pages, used by the browser tests here.
import { Page, Locator, expect } from "@playwright/test";

export function uiCredentials() {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to the seeded user's sign-in");
  return { username, password };
}

export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  readonly error: Locator;
  constructor(readonly page: Page) {
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.submit = page.getByRole("button", { name: "Sign in" });
    this.error = page.getByTestId("login-error");
  }
  async signIn(email: string, password: string) {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.submit.click();
  }
}

export class ItemsPage {
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly items: Locator;
  readonly userStatus: Locator;
  constructor(readonly page: Page) {
    this.nameInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.items = page.getByTestId("items-list").getByTestId("item");
    this.userStatus = page.getByTestId("user-status");
  }
  item(name: string): Locator {
    return this.items.filter({ hasText: name });
  }
  /** Fills the name, clicks Add item and returns the POST /api/items response. */
  async add(name: string) {
    await this.nameInput.fill(name);
    const response = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await this.addButton.click();
    return response;
  }
}

export class HomePage {
  readonly userStatus: Locator;
  readonly loginLink: Locator;
  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.loginLink = page.getByTestId("nav-login");
  }
  async expectStatus(text: string) {
    await expect(this.userStatus).toHaveText(text);
  }
}
