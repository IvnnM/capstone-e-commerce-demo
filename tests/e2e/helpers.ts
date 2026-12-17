import { expect, type Locator, type Page } from '@playwright/test';

export const CUSTOMER = {
  name: 'Demo Customer',
  email: 'customer@demo.example',
  password: 'demo',
  role: 'Customer',
} as const;

export const PERSONNEL = {
  name: 'Demo Personnel',
  email: 'personnel@demo.example',
  password: 'demo',
  role: 'Personnel',
} as const;

export type DemoRole = 'Customer' | 'Personnel';

export const GENERIC_LOGIN_ERROR =
  'Invalid credentials or role. Use one of the demo accounts listed below.';
export const STORAGE_LOGIN_ERROR =
  'Your session could not be saved in this browser.';

export async function gotoLogin(page: Page): Promise<void> {
  await page.goto('/#/login');
  await expect(page.getByTestId('login-submit')).toBeVisible();
}

interface SignInOptions {
  role?: DemoRole;
  email?: string;
  password?: string;
}

export async function fillLoginForm(
  page: Page,
  account: { email: string; password: string },
  options: SignInOptions = {},
): Promise<void> {
  const role = options.role ?? 'Customer';
  await page.getByTestId('login-role').selectOption(role);
  await page.getByTestId('login-email').fill(options.email ?? account.email);
  await page.getByTestId('login-password').fill(options.password ?? account.password);
}

export async function signIn(
  page: Page,
  account: typeof CUSTOMER | typeof PERSONNEL,
  options: SignInOptions = {},
): Promise<void> {
  await gotoLogin(page);
  await fillLoginForm(page, account, { role: options.role ?? account.role, ...options });
  await page.getByTestId('login-submit').click();
}

export async function storageSnapshot(page: Page): Promise<Record<string, string | null>> {
  return page.evaluate(() => {
    const entries: Record<string, string | null> = {};
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key !== null) entries[key] = localStorage.getItem(key);
    }
    return entries;
  });
}

export async function readSession(page: Page): Promise<Record<string, unknown> | null> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('cec:v1:session');
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  });
}

export async function seedDemoStorage(page: Page): Promise<void> {
  await page.evaluate(() => {
    localStorage.setItem(
      'cec:v1:demo-record',
      JSON.stringify({ id: 1, name: 'Edited record' }),
    );
    localStorage.setItem(
      'cec:v1:draft:product-form',
      JSON.stringify({ name: 'Draft product' }),
    );
    localStorage.setItem('other-app-key', 'keep-me');
    localStorage.setItem('pgd:v1:projects', '[]');
  });
}

export async function computedStyle(
  locator: Locator,
  property: string,
): Promise<string> {
  return locator.evaluate(
    (element, prop) => getComputedStyle(element).getPropertyValue(prop),
    property,
  );
}
