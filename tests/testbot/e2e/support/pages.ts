// Page objects for the app's login and items pages.
import { type Locator, type Page } from "@playwright/test";

/** The browser login from the run's environment. */
export function uiCredentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { username, password };
}

export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  readonly error: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByTestId("email-input");
    this.password = page.getByTestId("password-input");
    this.submit = page.getByTestId("login-submit");
    this.error = page.getByTestId("login-error");
  }

  async open(baseUrl: string) {
    await this.page.goto(`${baseUrl}/login`);
  }

  async signIn(email: string, password: string) {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.submit.click();
  }
}

export class ItemsPage {
  readonly userStatus: Locator;
  readonly nameInput: Locator;
  readonly submit: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly items: Locator;
  readonly logout: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.nameInput = page.getByTestId("item-name-input");
    this.submit = page.getByTestId("add-item-submit");
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
    this.logout = page.getByTestId("logout-button");
  }

  item(name: string): Locator {
    return this.items.filter({ hasText: name });
  }

  /** Types a name, submits, and returns the POST /api/items request and response it caused. */
  async add(name: string) {
    await this.nameInput.fill(name);
    const responsePromise = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await this.submit.click();
    return responsePromise;
  }
}
