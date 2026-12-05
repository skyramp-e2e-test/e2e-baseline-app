// Locators for the app's Home, Login and Items pages, shared by the browser tests.
import type { Page, Response } from '@playwright/test';

export const UI_URL =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_SERVICE_URL_APP || 'http://localhost:3000';

export function requireCredentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in as the seeded test user');
  }
  return { email, password };
}

export function appPages(page: Page) {
  return {
    userStatus: page.getByTestId('user-status'),
    navLogin: page.getByTestId('nav-login'),
    emailInput: page.getByTestId('email-input'),
    passwordInput: page.getByTestId('password-input'),
    loginSubmit: page.getByTestId('login-submit'),
    loginError: page.getByTestId('login-error'),
    itemNameInput: page.getByTestId('item-name-input'),
    addItemSubmit: page.getByTestId('add-item-submit'),
    itemError: page.getByTestId('item-error'),
    itemsList: page.getByTestId('items-list'),
    items: page.getByTestId('items-list').getByTestId('item'),
    item: (name: string) => page.getByTestId('items-list').getByTestId('item').filter({ hasText: name }),
    logoutButton: page.getByTestId('logout-button'),
  };
}

export async function submitLogin(page: Page, email: string, password: string) {
  const p = appPages(page);
  await p.emailInput.fill(email);
  await p.passwordInput.fill(password);
  await p.loginSubmit.click();
}

/** Clicks Add item and returns the POST /api/items response it caused. */
export async function addItem(page: Page, name: string): Promise<Response> {
  const p = appPages(page);
  await p.itemNameInput.fill(name);
  const response = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'POST');
  await p.addItemSubmit.click();
  return response;
}
