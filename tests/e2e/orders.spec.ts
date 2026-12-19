import { expect, test, type Page } from '@playwright/test';
import {
  CUSTOMER,
  chooseCheckoutCity,
  signIn,
  signInAsPersonnel,
} from './helpers';

interface CheckoutDetails {
  productId?: string;
  quantity?: string;
  phone?: string;
  address?: string;
  note?: string;
  payment?: 'cod' | 'gcash';
  cityId?: string;
}

async function placeOrderThroughUi(
  page: Page,
  details: CheckoutDetails = {},
): Promise<void> {
  const productId = details.productId ?? 'dry-acid-5kg';
  await signIn(page, CUSTOMER);
  await expect(page).toHaveURL(/#\/shop$/);
  await page.getByTestId(`view-product-${productId}`).click();
  if (details.quantity) {
    await page.getByTestId('product-quantity').fill(details.quantity);
  }
  await page.getByTestId('add-to-cart').click();
  await page.getByTestId('cart-button').click();
  await page.getByTestId('proceed-to-checkout').click();
  await expect(page).toHaveURL(/#\/checkout$/);
  await chooseCheckoutCity(page, details.cityId ?? 'batangas-city');
  await page.getByTestId('checkout-phone').fill(details.phone ?? '0917 555 0100');
  await page
    .getByTestId('checkout-address')
    .fill(details.address ?? '123 Pool Lane, Makati');
  if (details.note) await page.getByTestId('checkout-note').fill(details.note);
  if (details.payment === 'gcash') await page.getByTestId('payment-gcash').check();
  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('order-confirmation')).toBeVisible();
}

async function openPendingTransactions(page: Page): Promise<void> {
  await page.getByTestId('nav-transactions').click();
  await expect(page).toHaveURL(/#\/dashboard\/transactions$/);
  await expect(page.getByTestId('transactions-page')).toBeVisible();
  await expect(page.getByTestId('tab-pending')).toHaveAttribute(
    'aria-selected',
    'true',
  );
}

test.describe('Customer My Orders and delivery status', () => {
  test('customer finds a placed order in My Orders, expands details, and keeps it across reload', async ({
    page,
  }) => {
    await placeOrderThroughUi(page, {
      quantity: '2',
      note: 'Leave at the gate',
      payment: 'gcash',
    });
    await expect(page.getByTestId('order-id')).toHaveText('ORD-0013');
    await expect(page.getByTestId('view-orders')).toBeVisible();
    await page.getByTestId('view-orders').click();

    await expect(page).toHaveURL(/#\/orders$/);
    await expect(page.getByRole('heading', { name: 'My Orders', level: 1 })).toBeVisible();
    await expect(page.getByTestId('my-orders-link')).toHaveAttribute('aria-current', 'page');
    const navbar = page.locator('.orders-page .custom-navbar');
    await expect(navbar.getByText('Home', { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('shop-link')).toBeVisible();
    await expect(page.getByTestId('shop-link')).toHaveText('Shop');
    await expect(page.getByTestId('shop-link')).not.toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('cart-button')).toBeVisible();

    const summary = page.getByTestId('order-summary-ORD-0013');
    await expect(page.getByTestId('order-ORD-0013')).toBeVisible();
    await expect(summary).toContainText('ORD-0013');
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('Pending');
    await expect(page.getByTestId('order-total-ORD-0013')).toHaveText('₱750');
    await expect(page.getByTestId('order-items-ORD-0013')).not.toBeVisible();

    await summary.click();
    const details = page.getByTestId('order-ORD-0013');
    await expect(page.getByTestId('order-items-ORD-0013')).toBeVisible();
    await expect(page.getByTestId('order-items-ORD-0013')).toContainText(
      'Dry Acid 5kg × 2',
    );
    await expect(details).toContainText('123 Pool Lane, Makati');
    await expect(details).toContainText('0917 555 0100');
    await expect(details).toContainText('GCash (demo only)');
    await expect(details).toContainText('Leave at the gate');
    await expect(details).toContainText('₱700');
    await expect(
      page.getByTestId('order-progress-ORD-0013').locator('[aria-current="step"]'),
    ).toHaveText('Pending');

    // Order history and open state survive a reload; orders remain editable by staff.
    await page.reload();
    await expect(page.getByTestId('order-ORD-0013')).toBeVisible();
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('Pending');
    await expect(page.getByTestId('order-total-ORD-0013')).toHaveText('₱750');
  });

  test('guests see no My Orders link; /orders sends them through login and empty state', async ({
    page,
  }) => {
    await page.goto('/#/shop');
    await expect(page.getByTestId('my-orders-link')).toHaveCount(0);

    await page.goto('/#/orders');
    await expect(page).toHaveURL(/#\/login\?next=%2Forders$/);
    await expect(page.getByTestId('login-email')).toHaveValue(CUSTOMER.email);
    await page.getByTestId('login-submit').click();

    await expect(page).toHaveURL(/#\/orders$/);
    await expect(page.getByTestId('my-orders-link')).toBeVisible();
    await expect(page.getByTestId('orders-empty')).toBeVisible();
    await expect(page.getByTestId('orders-empty')).toContainText('No orders yet');
    await page.getByTestId('orders-start-shopping').click();
    await expect(page).toHaveURL(/#\/shop$/);
  });

  test('Personnel visiting /orders is redirected to the dashboard with seeded totals', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await expect(page).toHaveURL(/#\/dashboard$/);

    await page.goto('/#/orders');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByTestId('dashboard-page')).toBeVisible();
    await expect(page.getByTestId('stat-transactions-value')).toHaveText('12');
    await expect(page.getByTestId('stat-pending-value')).toHaveText('3');
  });

  test('Personnel Transactions workspace lists seeded orders in their status tabs', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await openPendingTransactions(page);

    await expect(page.getByTestId('tab-count-pending')).toHaveText('3');
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('4');
    await expect(page.getByTestId('tab-count-delivered')).toHaveText('3');
    await expect(page.getByTestId('tab-count-declined')).toHaveText('2');
    await expect(page.getByTestId('transaction-order-ORD-0010')).toBeVisible();
    await expect(page.getByTestId('transaction-order-ORD-0011')).toBeVisible();
    await expect(page.getByTestId('transaction-order-ORD-0012')).toBeVisible();
    await expect(page.getByTestId('transaction-order-ORD-0013')).toHaveCount(0);
    await expect(page.getByTestId('order-status-ORD-0010')).toHaveText('Pending');
    await expect(page.getByTestId('order-location-ORD-0010')).toHaveText(
      'Lucban, Quezon',
    );
  });

  test('order moves Pending -> To Ship -> Delivered and Customer sees each status', async ({
    page,
  }) => {
    await placeOrderThroughUi(page, { productId: 'muriatic-acid' });
    await page.getByTestId('view-orders').click();
    await expect(page).toHaveURL(/#\/orders$/);
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('Pending');

    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await openPendingTransactions(page);
    await expect(page.getByTestId('tab-count-pending')).toHaveText('4');
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('4');
    await expect(page.getByTestId('transaction-order-ORD-0013')).toBeVisible();
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('Pending');
    await expect(page.getByTestId('order-decline-ORD-0013')).toBeVisible();
    await page.getByTestId('order-to-ship-ORD-0013').click();

    await expect(page.getByTestId('transaction-order-ORD-0013')).toHaveCount(0);
    await expect(page.getByTestId('tab-count-pending')).toHaveText('3');
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('5');

    await page.getByTestId('tab-to-ship').click();
    await expect(page).toHaveURL(/#\/dashboard\/transactions\?tab=to-ship$/);
    await expect(page.getByTestId('transaction-order-ORD-0013')).toBeVisible();
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('To Ship');
    await expect(page.getByTestId('order-to-ship-ORD-0013')).toHaveCount(0);
    await expect(page.getByTestId('order-decline-ORD-0013')).toHaveCount(0);
    await expect(page.getByTestId('order-deliver-ORD-0013')).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('transaction-order-ORD-0013')).toBeVisible();
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('To Ship');
    await expect(page.getByTestId('order-deliver-ORD-0013')).toBeVisible();

    await page.getByTestId('role-switch').selectOption('Customer');
    await expect(page).toHaveURL(/#\/shop$/);
    await page.getByTestId('my-orders-link').click();
    await expect(page).toHaveURL(/#\/orders$/);
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('To Ship');
    await page.getByTestId('order-summary-ORD-0013').click();
    await expect(
      page.getByTestId('order-progress-ORD-0013').locator('[aria-current="step"]'),
    ).toHaveText('To Ship');

    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await openPendingTransactions(page);
    await page.getByTestId('tab-to-ship').click();
    await page.getByTestId('order-deliver-ORD-0013').click();
    const dialog = page.getByRole('dialog', {
      name: 'Mark order ORD-0013 as delivered?',
    });
    await expect(dialog).toBeVisible();
    await page.getByTestId('confirm-deliver-order').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('transaction-order-ORD-0013')).toHaveCount(0);
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('4');
    await expect(page.getByTestId('tab-count-delivered')).toHaveText('4');

    await page.getByTestId('tab-delivered').click();
    await expect(page.getByTestId('transaction-order-ORD-0013')).toBeVisible();
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('Delivered');
    await expect(page.getByTestId('order-to-ship-ORD-0013')).toHaveCount(0);
    await expect(page.getByTestId('order-decline-ORD-0013')).toHaveCount(0);
    await expect(page.getByTestId('order-deliver-ORD-0013')).toHaveCount(0);

    await page.getByTestId('role-switch').selectOption('Customer');
    await expect(page).toHaveURL(/#\/shop$/);
    await page.getByTestId('my-orders-link').click();
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('Delivered');
    await page.getByTestId('order-summary-ORD-0013').click();
    await expect(
      page.getByTestId('order-progress-ORD-0013').locator('[aria-current="step"]'),
    ).toHaveText('Delivered');
  });

  test('declining a Pending order restores stock once and Customer sees Declined', async ({
    page,
  }) => {
    await placeOrderThroughUi(page, { quantity: '2' });
    await page.getByTestId('view-orders').click();
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('Pending');
    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await openPendingTransactions(page);
    await page.getByTestId('order-decline-ORD-0013').click();

    const dialog = page.getByRole('dialog', { name: 'Decline order ORD-0013?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/stock/i);
    await page.getByTestId('confirm-decline-order').click();
    await expect(dialog).toHaveCount(0);

    await expect(page.getByTestId('transaction-order-ORD-0013')).toHaveCount(0);
    await expect(page.getByTestId('tab-count-pending')).toHaveText('3');
    await expect(page.getByTestId('tab-count-declined')).toHaveText('3');

    const stored = await page.evaluate(() => ({
      products: JSON.parse(localStorage.getItem('cec:v1:products') ?? '[]') as Array<{
        id: string;
        stock: number;
      }>,
      orders: JSON.parse(localStorage.getItem('cec:v1:orders') ?? '[]') as Array<{
        id: string;
        status: string;
      }>,
    }));
    expect(stored.products.find((product) => product.id === 'dry-acid-5kg')?.stock).toBe(20);
    expect(stored.orders.find((order) => order.id === 'ORD-0013')?.status).toBe('Declined');

    await page.getByTestId('tab-declined').click();
    await expect(page.getByTestId('transaction-order-ORD-0013')).toBeVisible();
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('Declined');
    await expect(page.getByTestId('order-to-ship-ORD-0013')).toHaveCount(0);
    await expect(page.getByTestId('order-decline-ORD-0013')).toHaveCount(0);
    await expect(page.getByTestId('order-deliver-ORD-0013')).toHaveCount(0);

    await page.getByTestId('role-switch').selectOption('Customer');
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('product-stock-dry-acid-5kg')).toHaveText('In stock: 20');
    await page.getByTestId('my-orders-link').click();
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('Declined');
    await page.getByTestId('order-summary-ORD-0013').click();
    await expect(page.getByTestId('order-declined-ORD-0013')).toContainText(
      'This order was declined',
    );
    await expect(page.getByTestId('order-progress-ORD-0013')).toHaveCount(0);
    await expect(page.getByTestId('order-total-ORD-0013')).toHaveText('₱750');

    await page.reload();
    await expect(page.getByTestId('order-status-ORD-0013')).toHaveText('Declined');
    const stockAfterReload = await page.evaluate(() => {
      const products = JSON.parse(localStorage.getItem('cec:v1:products') ?? '[]') as Array<{
        id: string;
        stock: number;
      }>;
      return products.find((product) => product.id === 'dry-acid-5kg')?.stock;
    });
    expect(stockAfterReload).toBe(20);
  });
});
