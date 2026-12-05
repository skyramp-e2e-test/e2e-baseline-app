// Page objects for e2e-baseline-app's pages, located by their data-testid.
import type { Page } from "@playwright/test";
import { APP_URL } from "./app-api";

export const UI_URL = process.env.SKYRAMP_TEST_SERVICE_URL_UI || APP_URL;

export class HomePage {
  constructor(private page: Page) {}
  userStatus = () => this.page.getByTestId("user-status");
  heading = () => this.page.getByTestId("home-heading");
  loginLink = () => this.page.getByTestId("nav-login");
  goto = () => this.page.goto(`${UI_URL}/`);
}

export class LoginPage {
  constructor(private page: Page) {}
  email = () => this.page.getByTestId("email-input");
  password = () => this.page.getByTestId("password-input");
  submit = () => this.page.getByTestId("login-submit");
  error = () => this.page.getByTestId("login-error");
  goto = () => this.page.goto(`${UI_URL}/login`);
  async signIn(email: string, password: string) {
    await this.email().fill(email);
    await this.password().fill(password);
    await this.submit().click();
  }
}

export class ItemsPage {
  constructor(private page: Page) {}
  userStatus = () => this.page.getByTestId("user-status");
  nameInput = () => this.page.getByTestId("item-name-input");
  addButton = () => this.page.getByTestId("add-item-submit");
  error = () => this.page.getByTestId("item-error");
  list = () => this.page.getByTestId("items-list");
  items = () => this.list().getByTestId("item");
  item = (name: string) => this.items().filter({ hasText: name });
  logout = () => this.page.getByTestId("logout-button");
  goto = () => this.page.goto(`${UI_URL}/items`);
}
