import { expect, test, type Page } from '@playwright/test';
import { CUSTOMER, signIn, signInAsPersonnel } from './helpers';

async function openProducts(page: Page): Promise<void> {
  await signInAsPersonnel(page);
  await page.getByTestId('nav-products').click();
  await expect(page).toHaveURL(/#\/dashboard\/products$/);
  await expect(page.getByTestId('products-page')).toBeVisible();
}

async function visibleProductIds(page: Page): Promise<string[]> {
  const ids = await page.locator('[data-testid^="product-row-"]').evaluateAll((rows) =>
    rows.map((row) =>
      (row.getAttribute('data-testid') ?? '').replace('product-row-', ''),
    ),
  );
  return ids.sort();
}

async function storedProductCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('cec:v1:products');
    return raw ? (JSON.parse(raw) as unknown[]).length : 0;
  });
}

test.describe('US2 — Product and inventory management', () => {
  test('guards /dashboard/products to Personnel and opens from sidebar navigation', async ({
    page,
  }) => {
    await page.goto('/#/dashboard/products');
    await expect(page).toHaveURL(/#\/login$/);

    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);
    await page.goto('/#/dashboard/products');
    await expect(page).toHaveURL(/#\/shop$/);

    await page.goto('/#/dashboard');
    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await page.getByTestId('nav-products').click();
    await expect(page).toHaveURL(/#\/dashboard\/products$/);
    await expect(page.getByTestId('products-page')).toBeVisible();
    await expect(page.getByTestId('nav-products')).toHaveClass(/active/);
    await expect(page.getByTestId('nav-products')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('nav-dashboard')).not.toHaveClass(/active/);
  });

  test('lists the 12 seeded products with images, prices, stock, thresholds, and statuses', async ({
    page,
  }) => {
    await openProducts(page);

    const list = page.getByTestId('products-list');
    await expect(list).toBeVisible();
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(12);

    const expectations = [
      {
        id: 'dry-acid-5kg',
        price: '₱350',
        stock: '20',
        threshold: '5',
        status: 'In stock',
      },
      {
        id: 'leaf-scoop',
        price: '₱350',
        stock: '4',
        threshold: '5',
        status: 'Low stock',
      },
      {
        id: 'vacuum-head',
        price: '₱550',
        stock: '3',
        threshold: '5',
        status: 'Low stock',
      },
      {
        id: 'filter-parts',
        price: '₱420',
        stock: '0',
        threshold: '5',
        status: 'Out of stock',
      },
    ];

    for (const expected of expectations) {
      const row = page.getByTestId(`product-row-${expected.id}`);
      await expect(row).toBeVisible();
      await expect(page.getByTestId(`product-price-${expected.id}`)).toHaveText(
        expected.price,
      );
      await expect(page.getByTestId(`product-stock-${expected.id}`)).toHaveText(
        expected.stock,
      );
      await expect(
        page.getByTestId(`product-threshold-${expected.id}`),
      ).toHaveText(expected.threshold);
      await expect(page.getByTestId(`product-status-${expected.id}`)).toHaveText(
        expected.status,
      );
      await expect(page.getByTestId(`product-edit-${expected.id}`)).toBeVisible();
      await expect(page.getByTestId(`product-delete-${expected.id}`)).toBeVisible();
    }

    await expect(page.getByTestId('product-image-filter-parts')).toHaveAttribute(
      'src',
      '/assets/images/products/filter-parts.png',
    );
    await expect(page.getByTestId('product-row-leaf-scoop')).toContainText(
      'Leaf Scoop',
    );
    await expect(page.getByTestId('product-row-leaf-scoop')).toContainText(
      'Handheld mesh scoop for skimming leaves and debris.',
    );

    const images = page.locator('[data-testid^="product-row-"] img');
    const loaded = await images.evaluateAll((elements) =>
      elements.map((element) => {
        const img = element as HTMLImageElement;
        return {
          src: img.getAttribute('src') ?? '',
          loaded: img.complete && img.naturalWidth > 0,
        };
      }),
    );
    expect(loaded).toHaveLength(12);
    for (const image of loaded) {
      expect(image.src).toMatch(/^\/assets\/images\/products\/.+\.png$/);
      expect(image.loaded).toBe(true);
    }
  });

  test('filters by search text and stock status, including an empty combination', async ({
    page,
  }) => {
    await openProducts(page);

    const search = page.getByTestId('products-search');
    const statusFilter = page.getByTestId('products-status-filter');
    await expect(search).toHaveAccessibleName('Search products');
    await expect(statusFilter).toHaveAccessibleName('Stock status');

    await search.fill('ACID');
    expect(await visibleProductIds(page)).toEqual([
      'dry-acid-25kg',
      'dry-acid-5kg',
      'muriatic-acid',
    ]);

    await search.fill('   ');
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(12);

    await statusFilter.selectOption('low-stock');
    expect(await visibleProductIds(page)).toEqual(['leaf-scoop', 'vacuum-head']);

    await statusFilter.selectOption('out-of-stock');
    expect(await visibleProductIds(page)).toEqual(['filter-parts']);

    await statusFilter.selectOption('in-stock');
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(9);

    await statusFilter.selectOption('all');
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(12);

    await search.fill('dry');
    await statusFilter.selectOption('low-stock');
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(0);
    await expect(page.getByTestId('products-empty')).toHaveText(
      'No products match your search or filter.',
    );

    await search.fill('leaf');
    expect(await visibleProductIds(page)).toEqual(['leaf-scoop']);

    await search.fill('');
    await statusFilter.selectOption('all');
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(12);
    await expect(page.getByTestId('products-empty')).toHaveCount(0);
  });

  test('add-product form validates required fields and creates nothing when invalid', async ({
    page,
  }) => {
    await openProducts(page);
    const before = await storedProductCount(page);

    await page.getByTestId('add-product').click();
    const dialog = page.getByRole('dialog', { name: 'Add product' });
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('product-form')).toBeVisible();

    await page.getByTestId('save-product').click();
    await expect(page.getByTestId('product-error-name')).toHaveText(
      'Product name is required.',
    );
    await expect(page.getByTestId('product-error-price')).toHaveText(
      'Enter a price of 0 or more.',
    );
    await expect(page.getByTestId('product-error-stock')).toHaveText(
      'Stock must be a whole number of 0 or more.',
    );
    await expect(page.getByTestId('product-error-threshold')).toHaveText(
      'Restock threshold must be a whole number of 0 or more.',
    );
    await expect(page.getByTestId('product-error-image')).toHaveText(
      'Choose a product image.',
    );
    await expect(dialog).toBeVisible();

    await page.getByTestId('product-name').fill('   ');
    await page.getByTestId('product-price').fill('-5');
    await page.getByTestId('product-stock').fill('1.5');
    await page.getByTestId('product-threshold').fill('2.5');
    await page.getByTestId('save-product').click();

    await expect(page.getByTestId('product-error-name')).toHaveText(
      'Product name is required.',
    );
    await expect(page.getByTestId('product-error-price')).toHaveText(
      'Enter a price of 0 or more.',
    );
    await expect(page.getByTestId('product-error-stock')).toHaveText(
      'Stock must be a whole number of 0 or more.',
    );
    await expect(page.getByTestId('product-error-threshold')).toHaveText(
      'Restock threshold must be a whole number of 0 or more.',
    );
    await expect(page.getByTestId('product-error-image')).toHaveText(
      'Choose a product image.',
    );
    await expect(dialog).toBeVisible();

    await page.getByTestId('cancel-product').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(12);
    expect(await storedProductCount(page)).toBe(before);
  });

  test('creates a product from a preset image and shows it in the products list and shop', async ({
    page,
  }) => {
    await openProducts(page);
    const before = await storedProductCount(page);

    await page.getByTestId('add-product').click();
    const dialog = page.getByRole('dialog', { name: 'Add product' });
    await expect(dialog).toBeVisible();

    const form = page.getByTestId('product-form');
    await expect(form.locator('[data-testid^="product-image-"]')).toHaveCount(12);
    for (const [slug, label] of [
      ['dry-acid-5kg', 'Dry Acid 5kg'],
      ['fujichlon', 'Fuji Chlon 70%'],
      ['dicalite', 'Dicalite'],
      ['muriatic-acid', 'Muriatic Acid'],
      ['neo-chlor', 'Neo-Chlor'],
      ['algae-off', 'Algae Off'],
      ['dry-acid-25kg', 'Dry Acid 25kg'],
      ['dadi-de-powder', 'Dadi De Powder'],
      ['leaf-scoop', 'Leaf Scoop'],
      ['telescopic-handle', 'Telescopic Handle'],
      ['vacuum-head', 'Vacuum Head'],
      ['filter-parts', 'Filter Parts'],
    ] as const) {
      const radio = form.getByTestId(`product-image-${slug}`);
      await expect(radio).toHaveAttribute('type', 'radio');
      await expect(radio).toHaveAttribute('value', `/assets/images/products/${slug}.png`);
      await expect(form).toContainText(label);
    }

    await page.getByTestId('product-name').fill('Pool Clarifier');
    await page.getByTestId('product-description').fill('Keeps pool water clear.');
    await page.getByTestId('product-price').fill('499');
    await page.getByTestId('product-stock').fill('7');
    await page.getByTestId('product-threshold').fill('3');
    await form.getByTestId('product-image-neo-chlor').check();
    await page.getByTestId('save-product').click();
    await expect(dialog).toHaveCount(0);

    const row = page.getByTestId('product-row-pool-clarifier');
    await expect(row).toBeVisible();
    await expect(row).toContainText('Pool Clarifier');
    await expect(row).toContainText('Keeps pool water clear.');
    await expect(page.getByTestId('product-price-pool-clarifier')).toHaveText('₱499');
    await expect(page.getByTestId('product-stock-pool-clarifier')).toHaveText('7');
    await expect(page.getByTestId('product-threshold-pool-clarifier')).toHaveText('3');
    await expect(page.getByTestId('product-status-pool-clarifier')).toHaveText(
      'In stock',
    );
    await expect(page.getByTestId('product-image-pool-clarifier')).toHaveAttribute(
      'src',
      '/assets/images/products/neo-chlor.png',
    );
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(13);
    expect(await storedProductCount(page)).toBe(before + 1);

    await page.getByTestId('role-switch').selectOption('Customer');
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('[data-testid^="product-card-"]')).toHaveCount(13);
    const card = page.getByTestId('product-card-pool-clarifier');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Pool Clarifier');
    await expect(card).toContainText('Keeps pool water clear.');
    await expect(page.getByTestId('product-price-pool-clarifier')).toHaveText('₱499');
  });

  test('prefills edit, cancels without changes, and saves updates visible in list, shop, and low-stock', async ({
    page,
  }) => {
    await openProducts(page);

    await page.getByTestId('product-edit-leaf-scoop').click();
    const dialog = page.getByRole('dialog', { name: 'Edit product' });
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('product-name')).toHaveValue('Leaf Scoop');
    await expect(page.getByTestId('product-description')).toHaveValue(
      'Handheld mesh scoop for skimming leaves and debris.',
    );
    await expect(page.getByTestId('product-price')).toHaveValue('350');
    await expect(page.getByTestId('product-stock')).toHaveValue('4');
    await expect(page.getByTestId('product-threshold')).toHaveValue('5');
    await expect(page.getByTestId('product-form').getByTestId('product-image-leaf-scoop')).toBeChecked();

    await page.getByTestId('product-name').fill('Changed Name');
    await page.getByTestId('product-price').fill('999');
    await page.getByTestId('cancel-product').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('product-row-leaf-scoop')).toContainText(
      'Leaf Scoop',
    );
    await expect(page.getByTestId('product-price-leaf-scoop')).toHaveText('₱350');

    await page.getByTestId('product-edit-leaf-scoop').click();
    await expect(dialog).toBeVisible();
    await page.getByTestId('product-price').fill('400');
    await page.getByTestId('product-stock').fill('10');
    await page.getByTestId('product-threshold').fill('12');
    await page.getByTestId('save-product').click();
    await expect(dialog).toHaveCount(0);

    await expect(page.getByTestId('product-price-leaf-scoop')).toHaveText('₱400');
    await expect(page.getByTestId('product-stock-leaf-scoop')).toHaveText('10');
    await expect(page.getByTestId('product-threshold-leaf-scoop')).toHaveText('12');
    await expect(page.getByTestId('product-status-leaf-scoop')).toHaveText(
      'Low stock',
    );
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(12);

    await page.getByTestId('role-switch').selectOption('Customer');
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('product-price-leaf-scoop')).toHaveText('₱400');
    await expect(page.getByTestId('product-stock-leaf-scoop')).toHaveText(
      'In stock: 10',
    );

    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByTestId('low-stock-leaf-scoop')).toBeVisible();
    await expect(page.getByTestId('low-stock-current-leaf-scoop')).toHaveText('10');
    await expect(page.getByTestId('low-stock-threshold-leaf-scoop')).toHaveText(
      '12',
    );
  });

  test('delete asks for confirmation, removes from list/shop, prunes the cart, and keeps order snapshots', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);
    await page.getByTestId('view-product-dicalite').click();
    await page.getByTestId('add-to-cart').click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');

    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await page.getByTestId('nav-products').click();
    await expect(page.getByTestId('product-row-dicalite')).toBeVisible();

    await page.getByTestId('product-delete-dicalite').click();
    const dialog = page.getByRole('dialog', { name: 'Delete product?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Dicalite');
    await expect(dialog).toContainText(/shop/i);
    await expect(dialog).toContainText(/cart/i);
    await page.getByTestId('cancel-delete-product').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('product-row-dicalite')).toBeVisible();

    await page.getByTestId('product-delete-dicalite').click();
    await expect(dialog).toBeVisible();
    await page.getByTestId('confirm-delete-product').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('product-row-dicalite')).toHaveCount(0);
    await expect(page.locator('[data-testid^="product-row-"]')).toHaveCount(11);

    const stored = await page.evaluate(() => ({
      products: JSON.parse(localStorage.getItem('cec:v1:products') ?? '[]') as Array<{
        id: string;
      }>,
      cart: JSON.parse(localStorage.getItem('cec:v1:cart') ?? '[]') as Array<{
        productId: string;
      }>,
      orders: JSON.parse(localStorage.getItem('cec:v1:orders') ?? '[]') as Array<{
        items: Array<{ productId: string }>;
      }>,
    }));
    expect(stored.products.map((product) => product.id)).not.toContain('dicalite');
    expect(stored.cart.some((item) => item.productId === 'dicalite')).toBe(false);
    expect(
      stored.orders.some((order) =>
        order.items.some((item) => item.productId === 'dicalite'),
      ),
    ).toBe(true);

    await page.getByTestId('role-switch').selectOption('Customer');
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('[data-testid^="product-card-"]')).toHaveCount(11);
    await expect(page.getByTestId('product-card-dicalite')).toHaveCount(0);
    await expect(page.getByTestId('cart-count')).toHaveText('0');
    await page.getByTestId('cart-button').click();
    const cartDialog = page.getByRole('dialog', { name: 'Your Shopping Cart' });
    await expect(cartDialog).toContainText('Your cart is empty.');
    await expect(page.getByTestId('cart-line-dicalite')).toHaveCount(0);
  });

  test('out-of-stock seeded product cannot be added to the cart from the shop', async ({
    page,
  }) => {
    await page.goto('/#/shop');
    await expect(page.locator('[data-testid^="product-card-"]')).toHaveCount(12);
    const card = page.getByTestId('product-card-filter-parts');
    await expect(card).toBeVisible();
    await expect(page.getByTestId('product-stock-filter-parts')).toHaveText(
      'Out of stock',
    );

    await page.getByTestId('view-product-filter-parts').click();
    const dialog = page.getByRole('dialog', { name: 'Filter Parts' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('This product is out of stock.');
    await expect(page.getByTestId('add-to-cart')).toBeDisabled();
    await expect(page.getByTestId('cart-count')).toHaveText('0');
  });
});
