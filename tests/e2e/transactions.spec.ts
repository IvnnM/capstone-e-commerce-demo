import { expect, test, type Page } from '@playwright/test';
import { CUSTOMER, signIn, signInAsPersonnel } from './helpers';

async function openTransactions(page: Page, query = ''): Promise<void> {
  await signInAsPersonnel(page);
  await page.getByTestId('nav-transactions').click();
  if (query) {
    await page.goto(`/#/dashboard/transactions${query}`);
  }
  await expect(page).toHaveURL(
    new RegExp(`#\\/dashboard\\/transactions${query ? `\\?tab=${query.replace('?tab=', '')}` : ''}$`),
  );
  await expect(page.getByTestId('transactions-page')).toBeVisible();
}

async function activeOrderIds(page: Page): Promise<string[]> {
  const ids = await page
    .locator('[data-testid^="transaction-order-"]')
    .evaluateAll((cards) =>
      cards.map((card) =>
        (card.getAttribute('data-testid') ?? '').replace('transaction-order-', ''),
      ),
    );
  return ids.sort();
}

async function expectOrderIds(page: Page, expected: string[]): Promise<void> {
  await expect.poll(() => activeOrderIds(page)).toEqual(expected);
}

async function appendOrder(
  page: Page,
  order: Record<string, unknown>,
): Promise<void> {
  await page.evaluate((newOrder) => {
    const orders = JSON.parse(
      localStorage.getItem('cec:v1:orders') ?? '[]',
    ) as unknown[];
    orders.push(newOrder);
    localStorage.setItem('cec:v1:orders', JSON.stringify(orders));
  }, order);
}

async function storedOrderStatus(
  page: Page,
  orderId: string,
): Promise<string | undefined> {
  return page.evaluate((id) => {
    const orders = JSON.parse(
      localStorage.getItem('cec:v1:orders') ?? '[]',
    ) as Array<{ id: string; status: string }>;
    return orders.find((order) => order.id === id)?.status;
  }, orderId);
}

async function storedProductStock(
  page: Page,
  productId: string,
): Promise<number | undefined> {
  return page.evaluate((id) => {
    const products = JSON.parse(
      localStorage.getItem('cec:v1:products') ?? '[]',
    ) as Array<{ id: string; stock: number }>;
    return products.find((product) => product.id === id)?.stock;
  }, productId);
}

function legacyOrder(id: string): Record<string, unknown> {
  return {
    id,
    customerName: 'Legacy Buyer',
    customerEmail: 'legacy.buyer@example.com',
    phone: '0900 000 0000',
    address: '1 Old Mill Rd, Batangas City',
    note: '',
    paymentMethod: 'Cash on Delivery',
    items: [
      {
        productId: 'dry-acid-5kg',
        name: 'Dry Acid 5kg',
        image: '/assets/images/products/dry-acid-5kg.png',
        unitPrice: 350,
        quantity: 1,
        lineTotal: 350,
      },
    ],
    subtotal: 350,
    deliveryFee: 50,
    total: 400,
    status: 'Pending',
    createdAt: new Date().toISOString(),
  };
}

test.describe('US3 — Transaction management', () => {
  test('guards /dashboard/transactions to Personnel and defaults to the Pending tab', async ({
    page,
  }) => {
    await page.goto('/#/dashboard/transactions');
    await expect(page).toHaveURL(/#\/login$/);

    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);
    await page.goto('/#/dashboard/transactions');
    await expect(page).toHaveURL(/#\/shop$/);

    await page.goto('/#/dashboard');
    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await page.getByTestId('nav-transactions').click();
    await expect(page).toHaveURL(/#\/dashboard\/transactions$/);
    await expect(page.getByTestId('transactions-page')).toBeVisible();
    await expect(page.getByTestId('nav-transactions')).toHaveClass(/active/);
    await expect(page.getByTestId('nav-transactions')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('tab-pending')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByTestId('tab-pending')).toHaveAttribute('role', 'tab');
    await expect(page.getByTestId('tab-to-ship')).toHaveAttribute(
      'aria-selected',
      'false',
    );
  });

  test('shows four tabs with live counts, defaults to Pending, and syncs tab clicks and query deep links', async ({
    page,
  }) => {
    await openTransactions(page);

    await expect(page.getByTestId('tab-count-pending')).toHaveText('3');
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('4');
    await expect(page.getByTestId('tab-count-delivered')).toHaveText('3');
    await expect(page.getByTestId('tab-count-declined')).toHaveText('2');
    await expectOrderIds(page, [
      'ORD-0010',
      'ORD-0011',
      'ORD-0012',
    ]);

    await page.getByTestId('tab-to-ship').click();
    await expect(page).toHaveURL(/#\/dashboard\/transactions\?tab=to-ship$/);
    await expect(page.getByTestId('tab-to-ship')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByTestId('tab-pending')).toHaveAttribute(
      'aria-selected',
      'false',
    );
    await expectOrderIds(page, [
      'ORD-0006',
      'ORD-0007',
      'ORD-0008',
      'ORD-0009',
    ]);

    await page.getByTestId('tab-delivered').click();
    await expect(page).toHaveURL(/#\/dashboard\/transactions\?tab=delivered$/);
    await expectOrderIds(page, [
      'ORD-0001',
      'ORD-0003',
      'ORD-0004',
    ]);

    await page.getByTestId('tab-declined').click();
    await expect(page).toHaveURL(/#\/dashboard\/transactions\?tab=declined$/);
    await expectOrderIds(page, ['ORD-0002', 'ORD-0005']);

    await page.getByTestId('tab-pending').click();
    await expect(page).toHaveURL(/#\/dashboard\/transactions\?tab=pending$/);
    await expectOrderIds(page, [
      'ORD-0010',
      'ORD-0011',
      'ORD-0012',
    ]);

    // Deep links select the requested tab; unknown values fall back to Pending.
    await page.goto('/#/dashboard/transactions?tab=to-ship');
    await expect(page.getByTestId('tab-to-ship')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expectOrderIds(page, [
      'ORD-0006',
      'ORD-0007',
      'ORD-0008',
      'ORD-0009',
    ]);

    await page.goto('/#/dashboard/transactions?tab=delivered');
    await expect(page.getByTestId('tab-delivered')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expectOrderIds(page, [
      'ORD-0001',
      'ORD-0003',
      'ORD-0004',
    ]);

    await page.goto('/#/dashboard/transactions?tab=declined');
    await expect(page.getByTestId('tab-declined')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expectOrderIds(page, ['ORD-0002', 'ORD-0005']);

    await page.goto('/#/dashboard/transactions?tab=bogus');
    await expect(page.getByTestId('tab-pending')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expectOrderIds(page, [
      'ORD-0010',
      'ORD-0011',
      'ORD-0012',
    ]);
  });

  test('renders full Pending order details, actions, optional notes, and scoped search', async ({
    page,
  }) => {
    await openTransactions(page);

    const card = page.getByTestId('transaction-order-ORD-0010');
    await expect(card).toBeVisible();
    await expect(page.getByTestId('order-date-ORD-0010')).toHaveText(
      /\w{3} \d{1,2}, \d{4}/,
    );
    await expect(page.getByTestId('order-status-ORD-0010')).toHaveText('Pending');
    await expect(page.getByTestId('order-customer-ORD-0010')).toHaveText(
      'Daniel Ocampo',
    );
    await expect(page.getByTestId('order-email-ORD-0010')).toHaveText(
      'daniel.ocampo@example.com',
    );
    await expect(page.getByTestId('order-phone-ORD-0010')).toHaveText(
      '0926 555 0110',
    );
    await expect(page.getByTestId('order-address-ORD-0010')).toHaveText(
      '21 Lucban Town Center, Lucban',
    );
    await expect(page.getByTestId('order-location-ORD-0010')).toHaveText(
      'Lucban, Quezon',
    );
    const items = page.getByTestId('order-items-ORD-0010');
    await expect(items).toContainText('Dicalite × 2');
    await expect(items).toContainText('₱900');
    await expect(page.getByTestId('order-subtotal-ORD-0010')).toHaveText('₱900');
    await expect(page.getByTestId('order-delivery-fee-ORD-0010')).toHaveText(
      '₱50',
    );
    await expect(page.getByTestId('order-total-ORD-0010')).toHaveText('₱950');
    await expect(page.getByTestId('order-payment-ORD-0010')).toContainText(
      'GCash',
    );
    await expect(page.getByTestId('order-note-ORD-0010')).toContainText(
      'Deliver before noon.',
    );
    await expect(page.getByTestId('order-to-ship-ORD-0010')).toHaveText('To Ship');
    await expect(page.getByTestId('order-decline-ORD-0010')).toHaveText('Decline');
    await expect(page.getByTestId('order-deliver-ORD-0010')).toHaveCount(0);

    // ORD-0011 has no note, so no note element is rendered.
    await expect(page.getByTestId('transaction-order-ORD-0011')).toBeVisible();
    await expect(page.getByTestId('order-note-ORD-0011')).toHaveCount(0);
    await expect(page.getByTestId('order-location-ORD-0011')).toHaveText(
      'Imus City, Cavite',
    );

    // Terminal statuses show no action buttons.
    await page.getByTestId('tab-delivered').click();
    await expect(page.getByTestId('order-status-ORD-0001')).toHaveText(
      'Delivered',
    );
    await expect(page.getByTestId('order-to-ship-ORD-0001')).toHaveCount(0);
    await expect(page.getByTestId('order-decline-ORD-0001')).toHaveCount(0);
    await expect(page.getByTestId('order-deliver-ORD-0001')).toHaveCount(0);

    // Search filters the active tab by order ID, customer name, or email.
    await page.getByTestId('transactions-search').fill('mark');
    await expectOrderIds(page, []);
    await expect(page.getByTestId('transactions-empty')).toHaveText(
      'No orders match this view.',
    );

    await page.getByTestId('tab-to-ship').click();
    await expectOrderIds(page, ['ORD-0006']);

    await page.getByTestId('tab-pending').click();
    const search = page.getByTestId('transactions-search');
    await search.fill('0011');
    await expectOrderIds(page, ['ORD-0011']);
    await search.fill('nicole ramos');
    await expectOrderIds(page, ['ORD-0011']);
    await search.fill('KEVIN.AQUINO@EXAMPLE.COM');
    await expectOrderIds(page, ['ORD-0012']);
    await search.fill('no-such-order');
    await expectOrderIds(page, []);
    await expect(page.getByTestId('transactions-empty')).toBeVisible();
    await search.fill('');
    await expectOrderIds(page, [
      'ORD-0010',
      'ORD-0011',
      'ORD-0012',
    ]);
    await expect(page.getByTestId('transactions-empty')).toHaveCount(0);
  });

  test('moves a Pending order to To Ship immediately and updates tab counts', async ({
    page,
  }) => {
    await openTransactions(page);

    await page.getByTestId('order-to-ship-ORD-0010').click();
    await expect(page.getByTestId('transaction-order-ORD-0010')).toHaveCount(0);
    await expect(page.getByTestId('tab-count-pending')).toHaveText('2');
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('5');
    await expectOrderIds(page, ['ORD-0011', 'ORD-0012']);

    const stored = await storedOrderStatus(page, 'ORD-0010');
    expect(stored).toBe('To Ship');

    await page.getByTestId('tab-to-ship').click();
    await expect(page.getByTestId('transaction-order-ORD-0010')).toBeVisible();
    await expect(page.getByTestId('order-status-ORD-0010')).toHaveText('To Ship');
    await expect(page.getByTestId('order-deliver-ORD-0010')).toBeVisible();
    await expect(page.getByTestId('order-to-ship-ORD-0010')).toHaveCount(0);
    await expect(page.getByTestId('order-decline-ORD-0010')).toHaveCount(0);
  });

  test('declining a Pending order requires confirmation and restores stock exactly once', async ({
    page,
  }) => {
    await openTransactions(page);
    const neoChlorBefore = await storedProductStock(page, 'neo-chlor');
    const muriaticBefore = await storedProductStock(page, 'muriatic-acid');
    expect(neoChlorBefore).toBe(16);
    expect(muriaticBefore).toBe(25);

    await page.getByTestId('order-decline-ORD-0011').click();
    const dialog = page.getByRole('dialog', { name: 'Decline order ORD-0011?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/stock/i);
    await page.getByTestId('cancel-order-action').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('transaction-order-ORD-0011')).toBeVisible();
    await expect(page.getByTestId('tab-count-declined')).toHaveText('2');
    expect(await storedProductStock(page, 'neo-chlor')).toBe(16);
    expect(await storedProductStock(page, 'muriatic-acid')).toBe(25);

    await page.getByTestId('order-decline-ORD-0011').click();
    await expect(dialog).toBeVisible();
    await page.getByTestId('confirm-decline-order').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('transaction-order-ORD-0011')).toHaveCount(0);
    await expect(page.getByTestId('tab-count-pending')).toHaveText('2');
    await expect(page.getByTestId('tab-count-declined')).toHaveText('3');
    expect(await storedOrderStatus(page, 'ORD-0011')).toBe('Declined');
    expect(await storedProductStock(page, 'neo-chlor')).toBe(17);
    expect(await storedProductStock(page, 'muriatic-acid')).toBe(27);

    await page.getByTestId('tab-declined').click();
    await expect(page.getByTestId('transaction-order-ORD-0011')).toBeVisible();
    await expect(page.getByTestId('order-status-ORD-0011')).toHaveText('Declined');
    await expect(page.getByTestId('order-to-ship-ORD-0011')).toHaveCount(0);
    await expect(page.getByTestId('order-decline-ORD-0011')).toHaveCount(0);
    await expect(page.getByTestId('order-deliver-ORD-0011')).toHaveCount(0);

    // Reloading does not restore stock a second time.
    await page.reload();
    await expect(page.getByTestId('transactions-page')).toBeVisible();
    await expect(page.getByTestId('tab-count-declined')).toHaveText('3');
    expect(await storedProductStock(page, 'neo-chlor')).toBe(17);
    expect(await storedProductStock(page, 'muriatic-acid')).toBe(27);
  });

  test('delivering a To Ship order requires confirmation and moves it to Delivered', async ({
    page,
  }) => {
    await openTransactions(page, '?tab=to-ship');

    await page.getByTestId('order-deliver-ORD-0006').click();
    const dialog = page.getByRole('dialog', {
      name: 'Mark order ORD-0006 as delivered?',
    });
    await expect(dialog).toBeVisible();
    await page.getByTestId('cancel-order-action').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('transaction-order-ORD-0006')).toBeVisible();
    await expect(page.getByTestId('tab-count-delivered')).toHaveText('3');

    await page.getByTestId('order-deliver-ORD-0006').click();
    await expect(dialog).toBeVisible();
    await page.getByTestId('confirm-deliver-order').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('transaction-order-ORD-0006')).toHaveCount(0);
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('3');
    await expect(page.getByTestId('tab-count-delivered')).toHaveText('4');
    expect(await storedOrderStatus(page, 'ORD-0006')).toBe('Delivered');

    await page.getByTestId('tab-delivered').click();
    await expect(page.getByTestId('transaction-order-ORD-0006')).toBeVisible();
    await expect(page.getByTestId('order-status-ORD-0006')).toHaveText(
      'Delivered',
    );
    await expect(page.getByTestId('order-to-ship-ORD-0006')).toHaveCount(0);
    await expect(page.getByTestId('order-decline-ORD-0006')).toHaveCount(0);
    await expect(page.getByTestId('order-deliver-ORD-0006')).toHaveCount(0);
  });

  test('legacy orders without a map pin render No map pin in the Pending list', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await appendOrder(page, legacyOrder('ORD-0099'));
    await page.goto('/#/dashboard/transactions?tab=pending');
    await expect(page.getByTestId('transactions-page')).toBeVisible();

    await expect(page.getByTestId('tab-count-pending')).toHaveText('4');
    await expect(page.getByTestId('transaction-order-ORD-0099')).toBeVisible();
    await expect(page.getByTestId('order-location-ORD-0099')).toHaveText(
      'No map pin',
    );
    await expect(page.getByTestId('order-customer-ORD-0099')).toHaveText(
      'Legacy Buyer',
    );
    await expect(page.getByTestId('order-total-ORD-0099')).toHaveText('₱400');
  });

  test('a live Demo Customer order status is reflected on the customer My Orders page after refresh', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await appendOrder(page, {
      id: 'ORD-0098',
      customerName: 'Demo Customer',
      customerEmail: 'customer@demo.example',
      phone: '0917 555 0198',
      address: '98 Live Order St, Batangas City',
      note: 'Customer live order.',
      paymentMethod: 'Cash on Delivery',
      items: [
        {
          productId: 'dry-acid-5kg',
          name: 'Dry Acid 5kg',
          image: '/assets/images/products/dry-acid-5kg.png',
          unitPrice: 350,
          quantity: 1,
          lineTotal: 350,
        },
      ],
      subtotal: 350,
      deliveryFee: 50,
      total: 400,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      city: 'Batangas City',
      province: 'Batangas',
      latitude: 13.7565,
      longitude: 121.0583,
    });

    await page.goto('/#/dashboard/transactions?tab=pending');
    await expect(page.getByTestId('transaction-order-ORD-0098')).toBeVisible();
    await page.getByTestId('order-to-ship-ORD-0098').click();
    await expect(page.getByTestId('transaction-order-ORD-0098')).toHaveCount(0);

    await page.getByTestId('role-switch').selectOption('Customer');
    await expect(page).toHaveURL(/#\/shop$/);
    await page.getByTestId('my-orders-link').click();
    await expect(page).toHaveURL(/#\/orders$/);
    await page.reload();
    await expect(page.getByTestId('order-status-ORD-0098')).toHaveText('To Ship');

    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await page.goto('/#/dashboard/transactions?tab=to-ship');
    await page.getByTestId('order-deliver-ORD-0098').click();
    const dialog = page.getByRole('dialog', {
      name: 'Mark order ORD-0098 as delivered?',
    });
    await expect(dialog).toBeVisible();
    await page.getByTestId('confirm-deliver-order').click();
    await expect(dialog).toHaveCount(0);

    await page.getByTestId('role-switch').selectOption('Customer');
    await expect(page).toHaveURL(/#\/shop$/);
    await page.getByTestId('my-orders-link').click();
    await expect(page.getByTestId('order-status-ORD-0098')).toHaveText(
      'Delivered',
    );
  });
});
