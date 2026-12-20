import { expect, test, type Page } from '@playwright/test';
import {
  CUSTOMER,
  clickMapPolygon,
  signIn,
  signInAsPersonnel,
} from './helpers';

async function blockExternalRequests(page: Page): Promise<void> {
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (
      url.startsWith('http://127.0.0.1:5173') ||
      url.startsWith('http://localhost:5173') ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    ) {
      return route.continue();
    }
    return route.abort();
  });
}

function collectAppErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    const url = message.location().url ?? '';
    if (
      /tile\.openstreetmap\.org/i.test(`${text} ${url}`) ||
      /Failed to load resource/i.test(text) ||
      /ERR_FAILED|ERR_ABORTED|net::ERR/i.test(text)
    ) {
      return;
    }
    errors.push(`console: ${text}`);
  });
  return errors;
}

test.describe('US1 — Personnel dashboard overview', () => {
  test('guards /dashboard to Personnel and redirects other roles', async ({
    page,
  }) => {
    await page.goto('/#/dashboard');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();

    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);
    await page.goto('/#/dashboard');
    await expect(page).toHaveURL(/#\/shop$/);

    await page.goto('/#/dashboard/products');
    await expect(page).toHaveURL(/#\/shop$/);
    await page.goto('/#/dashboard/transactions');
    await expect(page).toHaveURL(/#\/shop$/);
    await page.goto('/#/dashboard/route');
    await expect(page).toHaveURL(/#\/shop$/);

    await page.goto('/#/dashboard');
    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByTestId('dashboard-page')).toBeVisible();
    await expect(page.getByTestId('nav-dashboard')).toHaveClass(/active/);
    await expect(page.getByTestId('nav-dashboard')).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('shows seeded stat cards, links them to transaction tabs, and renders chart summaries and low stock', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByTestId('dashboard-page')).toBeVisible();

    await expect(page.getByTestId('stat-transactions')).toContainText(
      'Total Transactions',
    );
    await expect(page.getByTestId('stat-transactions-value')).toHaveText('12');
    await expect(page.getByTestId('stat-revenue')).toContainText(
      'Total Revenue',
    );
    await expect(page.getByTestId('stat-revenue-value')).toHaveText('₱14,210');
    await expect(page.getByTestId('stat-pending-value')).toHaveText('3');
    await expect(page.getByTestId('stat-to-ship-value')).toHaveText('4');
    await expect(page.getByTestId('stat-delivered-value')).toHaveText('3');

    await expect(page.getByTestId('stat-pending-link')).toHaveAttribute(
      'href',
      '#/dashboard/transactions?tab=pending',
    );
    await expect(page.getByTestId('stat-to-ship-link')).toHaveAttribute(
      'href',
      '#/dashboard/transactions?tab=to-ship',
    );
    await expect(page.getByTestId('stat-delivered-link')).toHaveAttribute(
      'href',
      '#/dashboard/transactions?tab=delivered',
    );
    await expect(
      page.getByTestId('stat-transactions').locator('a'),
    ).toHaveCount(0);
    await expect(page.getByTestId('stat-revenue').locator('a')).toHaveCount(0);

    // Sales trend: 12 monthly summary rows; total matches non-Declined revenue.
    const trend = page.getByTestId('sales-trend-chart');
    await expect(trend).toBeVisible();
    const trendCanvas = page.getByTestId('sales-trend-canvas');
    await expect(trendCanvas).toBeVisible();
    await expect(trendCanvas).toHaveAttribute('role', 'img');
    await expect(trendCanvas).not.toHaveAttribute('aria-label', '');
    await expect(
      trend.locator('[data-testid^="sales-trend-month-"]'),
    ).toHaveCount(12);
    const trendValues = await trend
      .locator('[data-testid^="sales-trend-month-"]')
      .allTextContents();
    const trendTotal = trendValues.reduce((sum, text) => {
      const digits = text.replace(/[^\d]/g, '');
      return sum + Number(digits || 0);
    }, 0);
    expect(trendTotal).toBe(14210);
    await expect(page.getByTestId('sales-trend-empty')).toHaveCount(0);

    // Province revenue: fixed five provinces with amounts and percentages.
    const provinceChart = page.getByTestId('province-revenue-chart');
    await expect(provinceChart).toBeVisible();
    await expect(page.getByTestId('province-revenue-canvas')).toHaveAttribute(
      'role',
      'img',
    );
    const provinceExpectations: Array<[string, string]> = [
      ['Batangas', '₱2,960'],
      ['Cavite', '₱3,920'],
      ['Laguna', '₱3,090'],
      ['Quezon', '₱2,910'],
      ['Rizal', '₱1,330'],
    ];
    for (const [province, amount] of provinceExpectations) {
      const row = page.getByTestId(`province-revenue-${province}`);
      await expect(row).toContainText(province);
      await expect(row).toContainText(amount);
      await expect(row).toContainText('%');
    }
    await expect(page.getByTestId('province-revenue-empty')).toHaveCount(0);

    // Top products ordered by units, then revenue, then name.
    await expect(page.getByTestId('top-products-canvas')).toHaveAttribute(
      'role',
      'img',
    );
    const topExpectations = [
      { testId: 'top-product-0', name: 'Dicalite', units: '4', revenue: '₱1,800' },
      { testId: 'top-product-1', name: 'Dadi De Powder', units: '4', revenue: '₱1,520' },
      { testId: 'top-product-2', name: 'Fuji Chlon 70%', units: '3', revenue: '₱3,600' },
      { testId: 'top-product-3', name: 'Neo-Chlor', units: '3', revenue: '₱1,440' },
      { testId: 'top-product-4', name: 'Dry Acid 5kg', units: '3', revenue: '₱1,050' },
    ];
    for (const expected of topExpectations) {
      const row = page.getByTestId(expected.testId);
      await expect(row).toContainText(expected.name);
      await expect(row).toContainText(expected.units);
      await expect(row).toContainText(expected.revenue);
    }
    await expect(page.getByTestId('top-products-empty')).toHaveCount(0);

    // Low-stock table: 3 seeded products sorted stock asc then name asc.
    const lowStock = page.getByTestId('low-stock-table');
    await expect(lowStock).toContainText('Filter Parts');
    await expect(lowStock).toContainText('Vacuum Head');
    await expect(lowStock).toContainText('Leaf Scoop');
    await expect(
      lowStock.locator('[data-testid^="low-stock-current-"]'),
    ).toHaveCount(3);
    await expect(page.getByTestId('low-stock-current-filter-parts')).toHaveText(
      '0',
    );
    await expect(
      page.getByTestId('low-stock-threshold-filter-parts'),
    ).toHaveText('5');
    await expect(page.getByTestId('low-stock-current-vacuum-head')).toHaveText(
      '3',
    );
    await expect(
      page.getByTestId('low-stock-threshold-vacuum-head'),
    ).toHaveText('5');
    await expect(page.getByTestId('low-stock-current-leaf-scoop')).toHaveText(
      '4',
    );
    await expect(
      page.getByTestId('low-stock-threshold-leaf-scoop'),
    ).toHaveText('5');
    const rowIds = await lowStock
      .locator('[data-testid^="low-stock-"]:not([data-testid^="low-stock-current-"]):not([data-testid^="low-stock-threshold-"])')
      .evaluateAll((rows) =>
        rows
          .map((row) => row.getAttribute('data-testid'))
          .filter((id): id is string => id !== 'low-stock-table'),
      );
    expect(rowIds).toEqual([
      'low-stock-filter-parts',
      'low-stock-vacuum-head',
      'low-stock-leaf-scoop',
    ]);
    await expect(page.getByTestId('low-stock-empty')).toHaveCount(0);
  });

  test('renders the revenue map offline with 228 polygons, legend, and city popups', async ({
    page,
  }) => {
    const errors = collectAppErrors(page);
    await blockExternalRequests(page);
    await signInAsPersonnel(page);
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByTestId('dashboard-page')).toBeVisible();

    const mapCanvas = page.getByTestId('revenue-map-canvas');
    await expect(mapCanvas).toBeVisible();
    await expect(mapCanvas).toHaveAttribute('data-map-ready', 'true');

    const polygons = page.locator('[data-testid^="city-polygon-"]');
    await expect(polygons).toHaveCount(228);

    const legend = page.getByTestId('revenue-map-legend');
    for (const province of [
      'Batangas',
      'Cavite',
      'Laguna',
      'Quezon',
      'Rizal',
    ]) {
      await expect(legend).toContainText(province);
    }

    // Revenue city: Calamba City, Laguna — 1 order, ₱1,460, Neo-Chlor.
    await clickMapPolygon(page, 'city-polygon-calamba-city');
    const popup = page.getByTestId('city-popup');
    await expect(popup).toBeVisible();
    await expect(page.getByTestId('city-popup-name')).toHaveText(
      'Calamba City',
    );
    await expect(page.getByTestId('city-popup-province')).toHaveText('Laguna');
    await expect(page.getByTestId('city-popup-orders')).toHaveText(/1 orders?/);
    await expect(page.getByTestId('city-popup-revenue')).toHaveText('₱1,460');
    await expect(page.getByTestId('city-popup-top-product')).toHaveText(
      'Neo-Chlor',
    );

    // Neutral city: Tanauan City has no orders.
    await clickMapPolygon(page, 'city-polygon-tanauan-city');
    await expect(page.getByTestId('city-popup-name')).toHaveText(
      'Tanauan City',
    );
    await expect(page.getByTestId('city-popup-province')).toHaveText(
      'Batangas',
    );
    await expect(page.getByTestId('city-popup-orders')).toHaveText('0 orders');
    await expect(page.getByTestId('city-popup-revenue')).toHaveText('₱0');
    await expect(page.getByTestId('city-popup-top-product')).toHaveText('—');

    expect(errors).toEqual([]);
  });
});
