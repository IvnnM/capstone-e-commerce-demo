import { expect, test } from '@playwright/test';
import {
  CUSTOMER,
  fillLoginForm,
  gotoLogin,
  signIn,
  STORAGE_LOGIN_ERROR,
} from './helpers';

test.describe('Accessibility sweep', () => {
  test('login form follows a logical keyboard tab order and toggle works from the keyboard', async ({
    page,
  }) => {
    await gotoLogin(page);

    const activeTestId = () =>
      page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null);

    const order: Array<string | null> = [];
    for (let index = 0; index < 5; index += 1) {
      await page.keyboard.press('Tab');
      order.push(await activeTestId());
    }
    expect(order).toEqual([
      'login-back',
      'login-email',
      'login-password',
      'login-toggle-password',
      'login-submit',
    ]);

    // Shift+Tab back to the eye toggle and flip the password field with Space.
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByTestId('login-toggle-password')).toBeFocused();
    const password = page.getByTestId('login-password');
    await expect(password).toHaveAttribute('type', 'password');
    await page.keyboard.press('Space');
    await expect(password).toHaveAttribute('type', 'text');
    await expect(page.getByTestId('login-toggle-password')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.keyboard.press('Enter');
    await expect(password).toHaveAttribute('type', 'password');
    await expect(page.getByTestId('login-toggle-password')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  test('signed-in header controls are reachable by keyboard', async ({ page }) => {
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);

    await page.keyboard.press('Tab');
    await expect(page.locator('.shop-page .navbar-brand')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('shop-link')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('my-orders-link')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('cart-button')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('role-switch')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('logout')).toBeFocused();
  });

  test('logout dialog is a modal that traps focus, closes on Escape, and restores focus', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await page.getByTestId('logout').click();

    const dialog = page.getByRole('dialog', { name: 'Logout and reset data?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(dialog).toBeFocused();

    const close = dialog.getByRole('button', { name: 'Close' });
    const keep = dialog.getByTestId('cancel-logout');
    const confirm = dialog.getByTestId('confirm-logout');

    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(keep).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(confirm).toBeFocused();
    // Focus wraps inside the dialog rather than escaping to the page behind it.
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(confirm).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('logout')).toBeFocused();

    // Reopen with the keyboard, close via Keep data, and confirm focus returns again.
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(dialog).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(keep).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('logout')).toBeFocused();
  });
});

test.describe('Resilience sweep', () => {
  test('storage full or unavailable on sign-in shows the storage error, keeps signed out, and allows retry', async ({
    page,
  }) => {
    await gotoLogin(page);

    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      const holder = window as unknown as { __restoreSetItem?: () => void };
      holder.__restoreSetItem = () => {
        Storage.prototype.setItem = original;
      };
      Storage.prototype.setItem = function setItem(
        this: Storage,
        key: string,
        value: string,
      ) {
        if (key === 'cec:v1:session') {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        return original.call(this, key, value);
      };
    });

    await fillLoginForm(page, CUSTOMER);
    await page.getByTestId('login-submit').click();

    const error = page.getByTestId('login-error');
    await expect(error).toBeVisible();
    await expect(error).toHaveText(STORAGE_LOGIN_ERROR);
    await expect(error).toHaveAttribute('role', 'alert');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();
    // The filled form is preserved so the user can retry without retyping.
    await expect(page.getByTestId('login-email')).toHaveValue(CUSTOMER.email);
    await expect(page.getByTestId('login-password')).toHaveValue(CUSTOMER.password);

    // Storage recovers: retrying the same form signs the user in normally.
    await page.evaluate(() => {
      (window as unknown as { __restoreSetItem?: () => void }).__restoreSetItem?.();
    });
    await page.getByTestId('login-submit').click();
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
  });

  test('corrupt session on a protected address signs out and removes the stored key', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'cec:v1:session',
        JSON.stringify({ email: 'customer@demo.example', role: 'Admin' }),
      );
    });
    await page.goto('/#/dashboard');

    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();
  });
});
