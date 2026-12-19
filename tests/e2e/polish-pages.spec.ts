import { expect, test, type Page } from '@playwright/test';
import { CUSTOMER, fillLoginForm, gotoLogin, seedDemoStorage, signIn, signInAsPersonnel } from './helpers';

const PRODUCT_SAVE_ERROR =
  'The product could not be saved in this browser. Your changes were not stored.';
const PRODUCT_DELETE_ERROR =
  'The product could not be deleted from this browser. The catalog was not changed.';
const CHECKOUT_STORAGE_ERROR =
  'Your order could not be saved in this browser.';
const TRANSACTIONS_STORAGE_ERROR =
  'The order could not be saved in this browser. The list has been refreshed.';
const TRANSACTIONS_TRANSITION_ERROR =
  'The order could not be updated. The list has been refreshed from storage.';

async function failStorageKey(page: Page, keyToFail: string): Promise<void> {
  await page.evaluate((keyToFail) => {
    const holder = window as unknown as {
      __restoreSetItem?: () => void;
    };
    const original = Storage.prototype.setItem;
    holder.__restoreSetItem = () => {
      Storage.prototype.setItem = original;
    };
    Storage.prototype.setItem = function setItem(
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === keyToFail) {
        throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  }, keyToFail);
}

async function restoreStorage(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { __restoreSetItem?: () => void }).__restoreSetItem?.();
  });
}

async function openCheckoutWithItem(page: Page): Promise<void> {
  await signIn(page, CUSTOMER);
  await expect(page).toHaveURL(/#\/shop$/);
  await page.getByTestId('view-product-dry-acid-5kg').click();
  await page.getByTestId('add-to-cart').click();
  await page.getByTestId('cart-button').click();
  await page.getByTestId('proceed-to-checkout').click();
  await expect(page).toHaveURL(/#\/checkout$/);
  await expect(page.getByTestId('checkout-pin-map')).toHaveAttribute(
    'data-map-ready',
    'true',
  );
}

async function readJson<T>(page: Page, key: string): Promise<T> {
  return page.evaluate(
    (storageKey) => JSON.parse(localStorage.getItem(storageKey) ?? '[]') as T,
    key,
  );
}

test.describe('Accessibility sweep — personnel and checkout modules', () => {
  test('product form dialog traps focus, associates field errors, and restores focus on Escape', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await page.getByTestId('nav-products').click();
    await expect(page.getByTestId('products-page')).toBeVisible();

    const addButton = page.getByTestId('add-product');
    await addButton.click();
    const dialog = page.getByRole('dialog', { name: 'Add product' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(dialog).toBeFocused();

    // Shift+Tab from the dialog container wraps to the last focusable control.
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByTestId('save-product')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();

    // Submit empty: every invalid field is announced and linked to its error.
    await page.getByTestId('save-product').click();
    const name = page.getByTestId('product-name');
    await expect(page.getByTestId('product-error-name')).toHaveAttribute(
      'role',
      'alert',
    );
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(name).toHaveAttribute('aria-describedby', 'product-error-name');
    await expect(page.getByTestId('product-price')).toHaveAttribute(
      'aria-describedby',
      'product-error-price',
    );
    await expect(page.getByTestId('product-stock')).toHaveAttribute(
      'aria-describedby',
      'product-error-stock',
    );
    await expect(page.getByTestId('product-threshold')).toHaveAttribute(
      'aria-describedby',
      'product-error-threshold',
    );
    await expect(page.getByTestId('product-error-image')).toHaveAttribute(
      'role',
      'alert',
    );
    await expect(
      dialog.getByRole('group', { name: 'Product image' }),
    ).toHaveAttribute('aria-describedby', 'product-error-image');

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(addButton).toBeFocused();
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(12);
  });

  test('transaction tabs support roving keyboard navigation and confirmation dialogs restore focus', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await page.getByTestId('nav-transactions').click();
    await expect(page.getByTestId('transactions-page')).toBeVisible();

    const tablist = page.getByRole('tablist', { name: 'Order status' });
    await expect(tablist).toBeVisible();
    const pending = page.getByTestId('tab-pending');
    const toShip = page.getByTestId('tab-to-ship');
    const declined = page.getByTestId('tab-declined');
    const panel = page.getByRole('tabpanel');

    await expect(pending).toHaveAttribute('tabindex', '0');
    await expect(toShip).toHaveAttribute('tabindex', '-1');
    await expect(toShip).toHaveAttribute('aria-controls', 'transactions-panel');
    await expect(panel).toHaveAttribute('aria-labelledby', 'transactions-tab-pending');

    await pending.focus();
    await page.keyboard.press('ArrowRight');
    await expect(toShip).toBeFocused();
    await expect(toShip).toHaveAttribute('aria-selected', 'true');
    await expect(toShip).toHaveAttribute('tabindex', '0');
    await expect(pending).toHaveAttribute('aria-selected', 'false');
    await expect(page).toHaveURL(/#\/dashboard\/transactions\?tab=to-ship$/);
    await expect(panel).toHaveAttribute('aria-labelledby', 'transactions-tab-to-ship');

    await page.keyboard.press('End');
    await expect(declined).toBeFocused();
    await expect(declined).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await expect(pending).toBeFocused();
    await expect(pending).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(declined).toBeFocused();

    await pending.click();
    const declineButton = page.getByTestId('order-decline-ORD-0010');
    await declineButton.click();
    const dialog = page.getByRole('dialog', { name: 'Decline order ORD-0010?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(declineButton).toBeFocused();
    await expect(page.getByTestId('transaction-order-ORD-0010')).toBeVisible();
  });

  test('route planner works from the keyboard and exposes labeled map zoom controls', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await page.getByTestId('nav-route').click();
    await expect(page.getByTestId('route-page')).toBeVisible();
    await expect(page.getByTestId('route-map')).toHaveAttribute(
      'data-route-ready',
      'true',
    );

    const stops = page.locator('[data-testid^="route-stop-ORD-"]');
    await expect(stops).toHaveCount(4);
    const firstStop = stops.first();
    await firstStop.focus();
    await page.keyboard.press('Space');
    await expect(firstStop).not.toBeChecked();
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '3 of 4 stops selected',
    );

    for (const checkbox of await stops.all()) {
      if (await checkbox.isChecked()) {
        await checkbox.focus();
        await page.keyboard.press('Space');
      }
    }
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '0 of 4 stops selected',
    );
    const optimize = page.getByTestId('optimize-route');
    await expect(optimize).toBeDisabled();
    await expect(page.getByTestId('route-select-hint')).toHaveAttribute(
      'role',
      'status',
    );

    await firstStop.focus();
    await page.keyboard.press('Space');
    await expect(optimize).toBeEnabled();
    await optimize.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('route-summary')).toBeVisible();

    // Leaflet zoom controls are labeled buttons reachable from the keyboard.
    const zoomIn = page.getByTestId('route-map').getByRole('button', {
      name: 'Zoom in',
    });
    await expect(zoomIn).toBeVisible();
    await zoomIn.focus();
    await expect(zoomIn).toBeFocused();

    // Open a stop popup from the keyboard using the focusable map marker.
    const marker = page
      .locator('.leaflet-marker-icon', {
        has: page.locator('[data-testid^="route-marker-ORD-"]'),
      })
      .first();
    await marker.focus();
    await expect(marker).toBeFocused();
    await page.keyboard.press('Enter');
    const deliver = page.locator('[data-testid^="route-mark-delivered-"]').first();
    await expect(deliver).toBeVisible();
    await deliver.click();
    const dialog = page.getByRole('dialog', { name: /Mark order ORD-.* as delivered\?/ });
    await expect(dialog).toBeVisible();
    await expect(dialog).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('checkout map zoom is keyboard operable and required-detail errors associate with the fields', async ({
    page,
  }) => {
    await openCheckoutWithItem(page);
    const map = page.getByTestId('checkout-pin-map');
    const initialZoom = Number(await map.getAttribute('data-zoom'));
    const zoomIn = map.getByRole('button', { name: 'Zoom in' });
    await zoomIn.focus();
    await page.keyboard.press('Enter');
    await expect
      .poll(async () => Number(await map.getAttribute('data-zoom')))
      .toBe(initialZoom + 1);

    await page.getByTestId('checkout-city').selectOption('batangas-city');
    await page.getByTestId('place-order').click();

    const error = page.getByTestId('checkout-error');
    await expect(error).toHaveText(
      'Phone number and delivery address are required.',
    );
    await expect(error).toHaveAttribute('role', 'alert');
    const phone = page.getByTestId('checkout-phone');
    const address = page.getByTestId('checkout-address');
    await expect(phone).toBeFocused();
    await expect(phone).toHaveAttribute('aria-invalid', 'true');
    await expect(phone).toHaveAttribute('aria-describedby', 'checkout-error');
    await expect(address).toHaveAttribute('aria-invalid', 'true');
    await expect(address).toHaveAttribute('aria-describedby', 'checkout-error');

    await phone.fill('0917 555 0100');
    await expect(error).toHaveCount(0);
    await expect(phone).not.toHaveAttribute('aria-invalid', 'true');
    await expect(phone).not.toHaveAttribute('aria-describedby', 'checkout-error');
  });

  test('dashboard charts expose text summaries and the low-stock table is labeled', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await expect(page.getByTestId('dashboard-page')).toBeVisible();

    for (const testId of [
      'sales-trend-canvas',
      'province-revenue-canvas',
      'top-products-canvas',
    ]) {
      const canvas = page.getByTestId(testId);
      await expect(canvas).toHaveAttribute('role', 'img');
      const label = await canvas.getAttribute('aria-label');
      expect(label?.trim().length ?? 0).toBeGreaterThan(10);
    }
    await expect(
      page.getByRole('list', { name: 'Monthly sales summary' }),
    ).toBeVisible();
    await expect(
      page.locator('[data-testid^="sales-trend-month-"]'),
    ).toHaveCount(12);
    await expect(
      page.getByRole('list', { name: 'Province revenue summary' }),
    ).toBeVisible();
    await expect(
      page.getByRole('list', { name: 'Top products summary' }),
    ).toBeVisible();
    await expect(
      page.getByRole('table', {
        name: 'Products at or below their restock threshold',
      }),
    ).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Personnel modules' }),
    ).toBeVisible();
  });
});

test.describe('Resilience sweep — storage failures, legacy data, and resets', () => {
  test('product save and delete failures roll back the catalog and show clear errors', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await page.getByTestId('nav-products').click();
    await expect(page.getByTestId('products-page')).toBeVisible();
    const before = await readJson<unknown[]>(page, 'cec:v1:products');

    await page.getByTestId('add-product').click();
    await page.getByTestId('product-name').fill('Quota Product');
    await page.getByTestId('product-price').fill('500');
    await page.getByTestId('product-stock').fill('5');
    await page.getByTestId('product-threshold').fill('5');
    await page.getByTestId('product-form').getByTestId('product-image-neo-chlor').check();
    await failStorageKey(page, 'cec:v1:products');
    await page.getByTestId('save-product').click();

    const error = page.getByTestId('products-error');
    await expect(error).toBeVisible();
    await expect(error).toHaveAttribute('role', 'alert');
    await expect(error).toHaveText(PRODUCT_SAVE_ERROR);
    await expect(page.getByRole('dialog', { name: 'Add product' })).toBeVisible();
    await restoreStorage(page);
    await page.getByTestId('cancel-product').click();
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(12);
    expect(await readJson<unknown[]>(page, 'cec:v1:products')).toEqual(before);

    // Failure while pruning the cart rolls back the product deletion too.
    await failStorageKey(page, 'cec:v1:cart');
    await page.getByTestId('product-delete-leaf-scoop').click();
    const dialog = page.getByRole('dialog', { name: 'Delete product?' });
    await expect(dialog).toBeVisible();
    await page.getByTestId('confirm-delete-product').click();
    await expect(error).toBeVisible();
    await expect(error).toHaveText(PRODUCT_DELETE_ERROR);
    await restoreStorage(page);
    await expect(page.getByTestId('product-row-leaf-scoop')).toBeVisible();
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(12);
    expect(await readJson<unknown[]>(page, 'cec:v1:products')).toEqual(before);
  });

  test('checkout storage failure rolls back products, orders, and cart, then recovers on retry', async ({
    page,
  }) => {
    await openCheckoutWithItem(page);
    await page.getByTestId('checkout-city').selectOption('batangas-city');
    await page.getByTestId('checkout-phone').fill('0917 555 0100');
    await page
      .getByTestId('checkout-address')
      .fill('22 P. Burgos St, Batangas City');

    const before = await page.evaluate(() => ({
      products: localStorage.getItem('cec:v1:products'),
      orders: localStorage.getItem('cec:v1:orders'),
      cart: localStorage.getItem('cec:v1:cart'),
    }));

    await failStorageKey(page, 'cec:v1:orders');
    await page.getByTestId('place-order').click();
    const error = page.getByTestId('checkout-error');
    await expect(error).toBeVisible();
    await expect(error).toHaveAttribute('role', 'alert');
    await expect(error).toHaveText(CHECKOUT_STORAGE_ERROR);
    await expect(page.getByTestId('order-confirmation')).toHaveCount(0);
    expect(await page.evaluate(() => ({
      products: localStorage.getItem('cec:v1:products'),
      orders: localStorage.getItem('cec:v1:orders'),
      cart: localStorage.getItem('cec:v1:cart'),
    }))).toEqual(before);

    await restoreStorage(page);
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId('order-confirmation')).toBeVisible();
    await expect(page.getByTestId('order-id')).toHaveText('ORD-0013');
    await expect(page.getByTestId('confirmation-city')).toHaveText(
      'Batangas City',
    );
  });

  test('transaction storage failure keeps the status unchanged and stale declines are rejected', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await page.getByTestId('nav-transactions').click();
    await expect(page.getByTestId('transactions-page')).toBeVisible();
    const error = page.getByTestId('transactions-error');

    await failStorageKey(page, 'cec:v1:orders');
    await page.getByTestId('order-to-ship-ORD-0010').click();
    await expect(error).toBeVisible();
    await expect(error).toHaveAttribute('role', 'alert');
    await expect(error).toHaveText(TRANSACTIONS_STORAGE_ERROR);
    await expect(page.getByTestId('transaction-order-ORD-0010')).toBeVisible();
    await expect(page.getByTestId('tab-count-pending')).toHaveText('3');
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('4');
    await restoreStorage(page);

    // Open the decline confirmation, then simulate another tab moving the
    // order to To Ship before confirmation.
    await page.getByTestId('order-decline-ORD-0010').click();
    const dialog = page.getByRole('dialog', { name: 'Decline order ORD-0010?' });
    await expect(dialog).toBeVisible();
    await page.evaluate(() => {
      const orders = JSON.parse(
        localStorage.getItem('cec:v1:orders') ?? '[]',
      ) as Array<{ id: string; status: string }>;
      const target = orders.find((order) => order.id === 'ORD-0010');
      if (target) target.status = 'To Ship';
      localStorage.setItem('cec:v1:orders', JSON.stringify(orders));
    });
    await page.getByTestId('confirm-decline-order').click();
    await expect(dialog).toHaveCount(0);
    await expect(error).toBeVisible();
    await expect(error).toHaveText(TRANSACTIONS_TRANSITION_ERROR);
    await expect(page.getByTestId('transaction-order-ORD-0010')).toHaveCount(0);
    await expect(page.getByTestId('tab-count-pending')).toHaveText('2');
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('5');

    await page.getByTestId('tab-to-ship').click();
    await expect(page.getByTestId('transaction-order-ORD-0010')).toBeVisible();
    await expect(page.getByTestId('order-status-ORD-0010')).toHaveText('To Ship');
  });

  test('legacy products normalize thresholds to 5 and malformed stored records are discarded', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await page.evaluate(() => {
      const products = JSON.parse(
        localStorage.getItem('cec:v1:products') ?? '[]',
      ) as Array<Record<string, unknown>>;
      const legacy = { ...products[0] };
      delete legacy.restockThreshold;
      const invalidThreshold = { ...products[1], restockThreshold: 'five' };
      localStorage.setItem(
        'cec:v1:products',
        JSON.stringify([legacy, invalidThreshold, { id: 'broken' }]),
      );
      localStorage.setItem(
        'cec:v1:orders',
        JSON.stringify([{ id: 'bad' }, 'nope', null]),
      );
    });

    await page.goto('/#/dashboard/products');
    await expect(page.getByTestId('products-page')).toBeVisible();
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(1);
    await expect(page.getByTestId('product-row-dry-acid-5kg')).toBeVisible();
    await expect(page.getByTestId('product-threshold-dry-acid-5kg')).toHaveText(
      '5',
    );

    await page.goto('/#/dashboard/transactions?tab=pending');
    await expect(page.getByTestId('transactions-page')).toBeVisible();
    await expect(page.getByTestId('tab-count-pending')).toHaveText('0');
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('0');
    await expect(page.getByTestId('tab-count-delivered')).toHaveText('0');
    await expect(page.getByTestId('tab-count-declined')).toHaveText('0');
    await expect(page.getByTestId('transactions-empty')).toBeVisible();
    await expect(page.locator('[data-testid^="transaction-order-"]')).toHaveCount(0);
  });

  test('logout reset restores 12 products and 12 orders from every dashboard route while keeping unrelated keys', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const routes: Array<[string, string]> = [
      ['/dashboard', 'dashboard-page'],
      ['/dashboard/products', 'products-page'],
      ['/dashboard/transactions', 'transactions-page'],
      ['/dashboard/route', 'route-page'],
    ];

    for (const [route, pageTestId] of routes) {
      if (await page.getByTestId('login-submit').count()) {
        await fillLoginForm(page, CUSTOMER);
        await page.getByTestId('login-submit').click();
        await expect(page).toHaveURL(/#\/shop$/);
        await page.getByTestId('role-switch').selectOption('Personnel');
        await expect(page).toHaveURL(/#\/dashboard$/);
      } else {
        await signInAsPersonnel(page);
      }
      await seedDemoStorage(page);
      await page.evaluate(() => {
        const products = JSON.parse(
          localStorage.getItem('cec:v1:products') ?? '[]',
        ) as Array<{ stock: number }>;
        if (products[0]) products[0].stock = 999;
        localStorage.setItem('cec:v1:products', JSON.stringify(products));
      });
      await page.goto(`/#${route}`);
      await expect(page.getByTestId(pageTestId)).toBeVisible();

      await page.getByTestId('logout').click();
      const dialog = page.getByRole('dialog', { name: 'Logout and reset data?' });
      await expect(dialog).toBeVisible();
      await dialog.getByTestId('confirm-logout').click();

      await expect(page).toHaveURL(/#\/shop$/);
      await expect(page.getByTestId('shop-login')).toBeVisible();
      const after = await page.evaluate(() => {
        const entries: Record<string, string> = {};
        for (let index = 0; index < localStorage.length; index += 1) {
          const key = localStorage.key(index);
          if (key !== null) entries[key] = localStorage.getItem(key) ?? '';
        }
        return entries;
      });
      expect(
        Object.keys(after)
          .filter((key) => key.startsWith('cec:v1:'))
          .sort(),
      ).toEqual(['cec:v1:orders', 'cec:v1:products']);
      const products = JSON.parse(after['cec:v1:products'] ?? '[]') as Array<{
        id: string;
        stock: number;
      }>;
      expect(products).toHaveLength(12);
      expect(products.find((product) => product.id === 'dry-acid-5kg')?.stock).toBe(
        20,
      );
      expect(JSON.parse(after['cec:v1:orders'] ?? '[]')).toHaveLength(12);
      expect(after['other-app-key']).toBe('keep-me');
      expect(after['pgd:v1:projects']).toBe('[]');
      expect(after).not.toHaveProperty('cec:v1:demo-record');
      expect(after).not.toHaveProperty('cec:v1:draft:product-form');

      await gotoLogin(page);
      await expect(page.getByTestId('login-submit')).toBeVisible();
    }
  });
});
