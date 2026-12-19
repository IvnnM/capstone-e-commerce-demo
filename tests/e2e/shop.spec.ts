import { expect, test } from '@playwright/test';
import { CUSTOMER, chooseCheckoutCity, signIn } from './helpers';

test.describe('Customer catalog, cart, and checkout', () => {
  test('guest sees the seeded catalog with no Home or Shop nav links', async ({ page }) => {
    await page.goto('/#/shop');
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();

    const navbar = page.locator('.shop-page .custom-navbar');
    await expect(navbar).toBeVisible();
    await expect(navbar.getByText('Home', { exact: true })).toHaveCount(0);
    await expect(navbar.getByText('Shop', { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('shop-login')).toBeVisible();
    await expect(page.getByTestId('cart-button')).toBeVisible();
    await expect(page.getByTestId('cart-count')).toHaveText('0');

    await expect(page.getByTestId('product-grid')).toBeVisible();
    await expect(page.locator('[data-testid^="product-card-"]')).toHaveCount(12);
    await expect(page.getByTestId('product-price-dry-acid-5kg')).toHaveText('₱350');
    await expect(page.getByTestId('product-price-fujichlon')).toHaveText('₱1,200');
    await expect(page.getByTestId('product-stock-dry-acid-5kg')).toHaveText('In stock: 20');
    await expect(page.getByTestId('product-stock-fujichlon')).toHaveText('In stock: 15');

    const images = page.locator('.product-card img');
    const loaded = await images.evaluateAll((elements) =>
      elements.map((element) => {
        const img = element as HTMLImageElement;
        return {
          src: img.getAttribute('src'),
          loaded: img.complete && img.naturalWidth > 0,
        };
      }),
    );
    expect(loaded).toHaveLength(12);
    for (const image of loaded) {
      expect(image.src).toMatch(/^\/assets\/images\/products\/.+\.png$/);
      expect(image.loaded).toBe(true);
    }
    await expect(page.locator('script[src^="http"], link[href^="http"]')).toHaveCount(0);
  });

  test('guest builds a cart, logs in at checkout, and places a pending order', async ({
    page,
  }) => {
    await page.goto('/#/shop');

    await page.getByTestId('view-product-dry-acid-5kg').click();
    const productDialog = page.getByRole('dialog', { name: 'Dry Acid 5kg' });
    await expect(productDialog).toBeVisible();
    await page.getByTestId('product-quantity').fill('2');
    await expect(page.getByTestId('product-line-total')).toHaveText('₱700');
    await page.getByTestId('add-to-cart').click();
    await expect(productDialog).toHaveCount(0);
    await expect(page.getByTestId('shop-notice')).toContainText(
      'Added 2 × Dry Acid 5kg to your cart.',
    );
    await expect(page.getByTestId('cart-count')).toHaveText('2');

    await page.getByTestId('view-product-fujichlon').click();
    await page.getByTestId('add-to-cart').click();
    await expect(page.getByTestId('cart-count')).toHaveText('3');

    // Cart persists across a reload for guests.
    await page.reload();
    await expect(page.getByTestId('cart-count')).toHaveText('3');
    await expect(page.getByTestId('product-grid')).toBeVisible();

    await page.getByTestId('cart-button').click();
    const cartDialog = page.getByRole('dialog', { name: 'Your Shopping Cart' });
    await expect(cartDialog).toBeVisible();
    await expect(page.getByTestId('cart-line-dry-acid-5kg')).toBeVisible();
    await expect(page.getByTestId('cart-line-fujichlon')).toBeVisible();
    await expect(page.getByTestId('cart-subtotal')).toHaveText('₱1,900');

    await page.getByTestId('cart-qty-dry-acid-5kg').fill('1');
    await expect(page.getByTestId('cart-subtotal')).toHaveText('₱1,550');
    await page.getByTestId('cart-remove-fujichlon').click();
    await expect(page.getByTestId('cart-line-fujichlon')).toHaveCount(0);
    await expect(page.getByTestId('cart-subtotal')).toHaveText('₱350');
    await expect(page.getByTestId('cart-count')).toHaveText('1');

    await page.getByTestId('proceed-to-checkout').click();
    await expect(page).toHaveURL(/#\/login\?next=%2Fcheckout$/);
    await expect(page.getByTestId('login-email')).toHaveValue(CUSTOMER.email);
    await expect(page.getByTestId('login-password')).toHaveValue(CUSTOMER.password);
    await page.getByTestId('login-submit').click();

    await expect(page).toHaveURL(/#\/checkout$/);
    await expect(page.getByTestId('checkout-name')).toHaveText('Demo Customer');
    await expect(page.getByTestId('checkout-email')).toHaveText(CUSTOMER.email);
    await expect(page.getByTestId('checkout-subtotal')).toHaveText('₱350');
    await expect(page.getByTestId('checkout-delivery-fee')).toHaveText('₱50');
    await expect(page.getByTestId('checkout-total')).toHaveText('₱400');

    await page.getByTestId('checkout-phone').fill('0917 555 0100');
    await page.getByTestId('checkout-address').fill('123 Pool Lane, Makati');
    await chooseCheckoutCity(page, 'batangas-city');
    await expect(page.getByTestId('checkout-pin-summary')).toHaveText(
      'Batangas City, Batangas · 13.72245, 121.10238',
    );
    await page.getByTestId('checkout-note').fill('Leave at the gate');
    await page.getByTestId('payment-gcash').check();
    await page.getByTestId('place-order').click();

    const confirmation = page.getByTestId('order-confirmation');
    await expect(confirmation).toBeVisible();
    await expect(page.getByTestId('order-id')).toHaveText('ORD-0013');
    await expect(page.getByTestId('order-status')).toHaveText('Pending');
    await expect(page.getByTestId('confirmation-subtotal')).toHaveText('₱350');
    await expect(page.getByTestId('confirmation-total')).toHaveText('₱400');
    await expect(page.getByTestId('confirmation-city')).toHaveText(
      'Batangas City',
    );
    await expect(page.getByTestId('confirmation-province')).toHaveText(
      'Batangas',
    );
    await expect(confirmation).toContainText('GCash (demo only)');
    await expect(confirmation).toContainText('123 Pool Lane, Makati');
    await expect(confirmation).toContainText('Leave at the gate');

    const stored = await page.evaluate(() => ({
      products: JSON.parse(localStorage.getItem('cec:v1:products') ?? '[]') as Array<{
        id: string;
        stock: number;
      }>,
      orders: JSON.parse(localStorage.getItem('cec:v1:orders') ?? '[]') as Array<{
        id: string;
        status: string;
        paymentMethod: string;
        subtotal: number;
        deliveryFee: number;
        total: number;
        phone: string;
        address: string;
        note: string;
        items: Array<Record<string, unknown>>;
      }>,
      cart: JSON.parse(localStorage.getItem('cec:v1:cart') ?? '[]') as unknown[],
    }));
    expect(stored.products.find((product) => product.id === 'dry-acid-5kg')?.stock).toBe(19);
    expect(stored.products.find((product) => product.id === 'fujichlon')?.stock).toBe(15);
    expect(stored.orders).toHaveLength(13);
    const placed = stored.orders.find((order) => order.id === 'ORD-0013');
    expect(placed).toMatchObject({
      id: 'ORD-0013',
      status: 'Pending',
      paymentMethod: 'GCash',
      subtotal: 350,
      deliveryFee: 50,
      total: 400,
      phone: '0917 555 0100',
      address: '123 Pool Lane, Makati',
      city: 'Batangas City',
      province: 'Batangas',
      latitude: 13.72245,
      longitude: 121.10238,
      note: 'Leave at the gate',
    });
    expect(placed?.items).toEqual([
      {
        productId: 'dry-acid-5kg',
        name: 'Dry Acid 5kg',
        image: '/assets/images/products/dry-acid-5kg.png',
        unitPrice: 350,
        quantity: 1,
        lineTotal: 350,
      },
    ]);
    expect(stored.cart).toEqual([]);

    await page.getByTestId('continue-shopping').click();
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('cart-count')).toHaveText('0');
    await expect(page.getByTestId('product-stock-dry-acid-5kg')).toHaveText('In stock: 19');
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');

    // Refreshing an empty checkout redirects a Customer back to the shop.
    await page.goto('/#/checkout');
    await expect(page).toHaveURL(/#\/shop$/);
  });

  test('signed-in Customer can use Cash on Delivery and sees required-field errors', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);

    await page.getByTestId('view-product-muriatic-acid').click();
    await page.getByTestId('add-to-cart').click();
    await page.getByTestId('cart-button').click();
    await page.getByTestId('proceed-to-checkout').click();
    await expect(page).toHaveURL(/#\/checkout$/);

    await chooseCheckoutCity(page, 'batangas-city');
    await expect(page.getByTestId('payment-cod')).toBeChecked();
    await page.getByTestId('checkout-phone').fill('   ');
    await page.getByTestId('checkout-address').fill('   ');
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId('checkout-error')).toHaveText(
      'Phone number and delivery address are required.',
    );
    await expect(page).toHaveURL(/#\/checkout$/);

    await page.getByTestId('checkout-phone').fill('0917 555 0100');
    await page.getByTestId('checkout-address').fill('456 Clear Water St, Pasig');
    await page.getByTestId('place-order').click();

    const confirmation = page.getByTestId('order-confirmation');
    await expect(confirmation).toBeVisible();
    await expect(page.getByTestId('confirmation-city')).toHaveText(
      'Batangas City',
    );
    await expect(page.getByTestId('confirmation-province')).toHaveText(
      'Batangas',
    );
    await expect(confirmation).toContainText('Cash on Delivery');
    await expect(confirmation).toContainText('456 Clear Water St, Pasig');
    await expect(page.getByTestId('order-id')).toHaveText('ORD-0013');
    await expect(page.getByTestId('confirmation-total')).toHaveText('₱230');
  });

  test('empty checkout redirects guests to login and then back to shop when the cart is empty', async ({
    page,
  }) => {
    await page.goto('/#/checkout');
    await expect(page).toHaveURL(/#\/login\?next=%2Fcheckout$/);
    await expect(page.getByTestId('login-email')).toHaveValue(CUSTOMER.email);
    await page.getByTestId('login-submit').click();
    await expect(page).toHaveURL(/#\/shop$/);
  });

  test('logout clears the cart and restores starter stock', async ({ page }) => {
    await signIn(page, CUSTOMER);
    await page.getByTestId('view-product-algae-off').click();
    await page.getByTestId('product-quantity').fill('3');
    await page.getByTestId('add-to-cart').click();
    await expect(page.getByTestId('cart-count')).toHaveText('3');
    expect(
      await page.evaluate(() => localStorage.getItem('cec:v1:cart')),
    ).toContain('algae-off');

    await page.getByTestId('logout').click();
    await page.getByTestId('confirm-logout').click();

    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('shop-login')).toBeVisible();
    await expect(page.getByTestId('cart-count')).toHaveText('0');
    await expect(page.getByTestId('product-stock-algae-off')).toHaveText('In stock: 12');
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:cart'))).toBeNull();
    expect(
      JSON.parse(await page.evaluate(() => localStorage.getItem('cec:v1:orders') ?? '[]')),
    ).toHaveLength(12);
  });
});
