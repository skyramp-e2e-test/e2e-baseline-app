// Page objects for the e2e-baseline-app pages the browser tests visit.
import type { Page } from "@playwright/test";

export class NavBar {
  constructor(private readonly page: Page) {}
  readonly loginLink = () => this.page.getByTestId("nav-login");
}

export class LoginPage {
  constructor(private readonly page: Page) {}
  readonly heading = () => this.page.getByRole("heading", { name: "Sign in" });
  readonly email = () => this.page.getByTestId("email-input");
  readonly password = () => this.page.getByTestId("password-input");
  readonly submit = () => this.page.getByTestId("login-submit");
  readonly error = () => this.page.getByTestId("login-error");

  async signIn(email: string, password: string) {
    await this.email().fill(email);
    await this.password().fill(password);
    await this.submit().click();
  }
}

export class ItemsPage {
  constructor(private readonly page: Page) {}
  readonly userStatus = () => this.page.getByTestId("user-status");
  readonly nameInput = () => this.page.getByTestId("item-name-input");
  readonly addButton = () => this.page.getByTestId("add-item-submit");
  readonly error = () => this.page.getByTestId("item-error");
  readonly list = () => this.page.getByTestId("items-list");
  readonly item = (name: string) => this.list().getByTestId("item").filter({ hasText: name });
}
