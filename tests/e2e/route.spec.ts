import { expect, test, type Page } from '@playwright/test';
import { CUSTOMER, signIn, signInAsPersonnel } from './helpers';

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

async function trackGeolocation(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const calls = { getCurrentPosition: 0, watchPosition: 0 };
    (window as unknown as { __geo?: typeof calls }).__geo = calls;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: () => {
          calls.getCurrentPosition += 1;
        },
        watchPosition: () => {
          calls.watchPosition += 1;
          return 1;
        },
        clearWatch: () => undefined,
      },
    });
  });
}

async function geolocationCalls(page: Page): Promise<{ getCurrentPosition: number; watchPosition: number }> {
  return page.evaluate(
    () =>
      (window as unknown as {
        __geo?: { getCurrentPosition: number; watchPosition: number };
      }).__geo ?? { getCurrentPosition: 0, watchPosition: 0 },
  );
}

async function openRoutePage(page: Page): Promise<void> {
  await signInAsPersonnel(page);
  await page.getByTestId('nav-route').click();
  await expect(page).toHaveURL(/#\/dashboard\/route$/);
  await expect(page.getByTestId('route-page')).toBeVisible();
}

async function readOrders(page: Page): Promise<Array<Record<string, unknown>>> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('cec:v1:orders');
    return raw ? (JSON.parse(raw) as Array<Record<string, unknown>>) : [];
  });
}

async function writeOrders(
  page: Page,
  orders: Array<Record<string, unknown>>,
): Promise<void> {
  await page.evaluate((next) => {
    localStorage.setItem('cec:v1:orders', JSON.stringify(next));
  }, orders);
}

async function markerNumbers(page: Page): Promise<string[]> {
  return page
    .locator('[data-testid^="route-marker-ORD-"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('data-stop-number') ?? ''),
    );
}

function parseMetric(text: string): number {
  return Number.parseFloat(text.replace(/[^\d.-]/g, ''));
}

test.describe('US4 — Route optimization with an interactive map', () => {
  test('guards /dashboard/route to Personnel and opens from sidebar navigation', async ({
    page,
  }) => {
    await page.goto('/#/dashboard/route');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();

    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);
    await page.goto('/#/dashboard/route');
    await expect(page).toHaveURL(/#\/shop$/);

    await page.goto('/#/dashboard');
    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await page.getByTestId('nav-route').click();
    await expect(page).toHaveURL(/#\/dashboard\/route$/);
    await expect(page.getByTestId('route-page')).toBeVisible();
    await expect(page.getByTestId('nav-route')).toHaveClass(/active/);
    await expect(page.getByTestId('nav-route')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('personnel-sidebar')).toBeVisible();
  });

  test('lists seeded To Ship stops checked by default, optimizes offline, and recomputes on selection change', async ({
    page,
  }) => {
    const errors = collectAppErrors(page);
    await blockExternalRequests(page);
    await trackGeolocation(page);
    await openRoutePage(page);

    const stops = page.getByTestId('route-stops');
    await expect(stops).toBeVisible();
    for (const id of ['ORD-0006', 'ORD-0007', 'ORD-0008', 'ORD-0009']) {
      const checkbox = page.getByTestId(`route-stop-${id}`);
      await expect(checkbox).toBeVisible();
      await expect(checkbox).toBeChecked();
    }
    await expect(page.locator('[data-testid^="route-stop-ORD-"]')).toHaveCount(4);
    await expect(stops).toContainText('ORD-0006');
    await expect(stops).toContainText('Calamba City');
    await expect(stops).toContainText('ORD-0007');
    await expect(stops).toContainText('Lipa City');
    await expect(stops).toContainText('ORD-0008');
    await expect(stops).toContainText('Dasmariñas City');
    await expect(stops).toContainText('ORD-0009');
    await expect(stops).toContainText('Antipolo City');
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '4 of 4 stops selected',
    );
    await expect(page.getByTestId('optimize-route')).toBeEnabled();
    await expect(page.getByTestId('route-select-hint')).toHaveCount(0);
    await expect(page.getByTestId('route-summary')).toHaveCount(0);
    await expect(page.getByTestId('route-polyline')).toHaveCount(0);

    // Unchecking all stops disables optimization and shows the hint.
    for (const id of ['ORD-0006', 'ORD-0007', 'ORD-0008', 'ORD-0009']) {
      await page.getByTestId(`route-stop-${id}`).uncheck();
    }
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '0 of 4 stops selected',
    );
    await expect(page.getByTestId('optimize-route')).toBeDisabled();
    await expect(page.getByTestId('route-select-hint')).toBeVisible();
    await expect(page.getByTestId('route-select-hint')).toHaveText(
      'Select at least one stop to optimize.',
    );

    // Choose two stops and optimize.
    await page.getByTestId('route-stop-ORD-0006').check();
    await page.getByTestId('route-stop-ORD-0008').check();
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '2 of 4 stops selected',
    );
    await expect(page.getByTestId('route-select-hint')).toHaveCount(0);
    await expect(page.getByTestId('optimize-route')).toBeEnabled();
    await page.getByTestId('optimize-route').click();

    const summary = page.getByTestId('route-summary');
    await expect(summary).toBeVisible();
    await expect(summary).toContainText('Total distance');
    await expect(summary).toContainText('Estimated travel time (35 km/h)');
    await expect(summary).toContainText('Random route time');
    await expect(summary).toContainText('Time saved');

    await expect(page.getByTestId('route-distance')).toHaveText(/^\d+\.\d km$/);
    await expect(page.getByTestId('route-optimal-time')).toHaveText(
      /^\d+\.\d min$/,
    );
    await expect(page.getByTestId('route-random-time')).toHaveText(
      /^\d+\.\d min$/,
    );
    await expect(page.getByTestId('route-minutes-saved')).toHaveText(
      /^\d+\.\d min$/,
    );
    const distanceKm = parseMetric(await page.getByTestId('route-distance').innerText());
    const optimalMinutes = parseMetric(
      await page.getByTestId('route-optimal-time').innerText(),
    );
    const randomMinutes = parseMetric(
      await page.getByTestId('route-random-time').innerText(),
    );
    const minutesSaved = parseMetric(
      await page.getByTestId('route-minutes-saved').innerText(),
    );
    expect(Math.abs(optimalMinutes - (distanceKm / 35) * 60)).toBeLessThan(0.6);
    expect(randomMinutes).toBeGreaterThanOrEqual(optimalMinutes - 0.2);
    expect(
      Math.abs(minutesSaved - Math.max(0, randomMinutes - optimalMinutes)),
    ).toBeLessThan(0.25);

    // Map: offline context polygons, store marker, numbered markers, polyline.
    const map = page.getByTestId('route-map');
    await expect(map).toBeVisible();
    await expect(map).toHaveAttribute('data-route-ready', 'true');
    await expect(page.getByTestId('route-store-marker')).toBeVisible();
    await expect(page.locator('[data-testid^="route-marker-ORD-"]')).toHaveCount(2);
    await expect(page.getByTestId('route-marker-ORD-0006')).toBeVisible();
    await expect(page.getByTestId('route-marker-ORD-0008')).toBeVisible();
    await expect(page.getByTestId('route-marker-ORD-0007')).toHaveCount(0);
    expect((await markerNumbers(page)).sort()).toEqual(['1', '2']);
    const polyline = page.getByTestId('route-polyline');
    await expect(polyline).toBeVisible();
    const pathData = await polyline.getAttribute('d');
    expect(pathData).toBeTruthy();
    expect(pathData?.startsWith('M')).toBe(true);
    await expect(
      page.locator('[data-testid^="route-city-polygon-"]'),
    ).toHaveCount(228);

    // Changing the selection while a plan exists recomputes automatically.
    await page.getByTestId('route-stop-ORD-0007').check();
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '3 of 4 stops selected',
    );
    await expect(summary).toBeVisible();
    await expect(page.locator('[data-testid^="route-marker-ORD-"]')).toHaveCount(3);
    await expect(page.getByTestId('route-marker-ORD-0007')).toBeVisible();
    expect((await markerNumbers(page)).sort()).toEqual(['1', '2', '3']);

    await page.getByTestId('route-stop-ORD-0006').uncheck();
    await expect(page.locator('[data-testid^="route-marker-ORD-"]')).toHaveCount(2);
    await expect(page.getByTestId('route-marker-ORD-0006')).toHaveCount(0);
    expect((await markerNumbers(page)).sort()).toEqual(['1', '2']);

    // Unchecking the remaining stops clears summary/markers and shows the hint.
    await page.getByTestId('route-stop-ORD-0007').uncheck();
    await page.getByTestId('route-stop-ORD-0008').uncheck();
    await expect(summary).toHaveCount(0);
    await expect(polyline).toHaveCount(0);
    await expect(page.locator('[data-testid^="route-marker-ORD-"]')).toHaveCount(0);
    await expect(page.getByTestId('route-select-hint')).toBeVisible();
    await expect(page.getByTestId('optimize-route')).toBeDisabled();

    // No geolocation call was made at any point.
    expect(await geolocationCalls(page)).toEqual({
      getCurrentPosition: 0,
      watchPosition: 0,
    });
    expect(errors).toEqual([]);
  });

  test('opens stop popups, confirms or cancels Mark Delivered, and recalculates the route', async ({
    page,
  }) => {
    await openRoutePage(page);
    await page.getByTestId('optimize-route').click();
    await expect(page.getByTestId('route-summary')).toBeVisible();
    await expect(page.getByTestId('route-map')).toHaveAttribute(
      'data-route-ready',
      'true',
    );

    await page.getByTestId('route-marker-ORD-0006').click();
    const popup = page.getByTestId('route-popup');
    await expect(popup).toBeVisible();
    await expect(page.getByTestId('route-popup-order')).toHaveText('ORD-0006');
    await expect(page.getByTestId('route-popup-customer')).toHaveText(
      'Mark Bautista',
    );
    await expect(page.getByTestId('route-popup-address')).toHaveText(
      '19 Rizal St, Calamba City',
    );
    await expect(page.getByTestId('route-popup-city')).toHaveText(
      'Calamba City, Laguna',
    );
    await expect(page.getByTestId('route-popup-total')).toHaveText('₱1,460');

    // Cancel leaves the order and route unchanged.
    await page.getByTestId('route-mark-delivered-ORD-0006').click();
    let dialog = page.getByRole('dialog', {
      name: 'Mark order ORD-0006 as delivered?',
    });
    await expect(dialog).toBeVisible();
    await page.getByTestId('cancel-order-action').click();
    await expect(dialog).toHaveCount(0);
    expect(
      (await readOrders(page)).find((order) => order.id === 'ORD-0006')?.status,
    ).toBe('To Ship');
    await expect(page.getByTestId('route-stop-ORD-0006')).toHaveCount(1);
    await expect(page.locator('[data-testid^="route-marker-ORD-"]')).toHaveCount(4);

    // Confirm delivers the order, removes the stop, and recalculates.
    await page.getByTestId('route-mark-delivered-ORD-0006').click();
    dialog = page.getByRole('dialog', {
      name: 'Mark order ORD-0006 as delivered?',
    });
    await expect(dialog).toBeVisible();
    await expect(
      page.getByTestId('confirm-deliver-order'),
    ).toBeVisible();
    await page.getByTestId('confirm-deliver-order').click();
    await expect(dialog).toHaveCount(0);

    await expect(page.getByTestId('route-stop-ORD-0006')).toHaveCount(0);
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '3 of 3 stops selected',
    );
    expect(
      (await readOrders(page)).find((order) => order.id === 'ORD-0006')?.status,
    ).toBe('Delivered');
    await expect(page.getByTestId('route-summary')).toBeVisible();
    await expect(page.getByTestId('route-marker-ORD-0006')).toHaveCount(0);
    await expect(page.locator('[data-testid^="route-marker-ORD-"]')).toHaveCount(3);
    await expect(page.getByTestId('route-polyline')).toBeVisible();
    expect((await markerNumbers(page)).sort()).toEqual(['1', '2', '3']);

    // Delivered status shows in Transactions and a new To Ship order appears here.
    await page.getByTestId('nav-transactions').click();
    await expect(page.getByTestId('transactions-page')).toBeVisible();
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('3');
    await expect(page.getByTestId('tab-count-delivered')).toHaveText('4');
    await page.getByTestId('tab-delivered').click();
    await expect(page.getByTestId('transaction-order-ORD-0006')).toBeVisible();
    await page.getByTestId('tab-pending').click();
    await page.getByTestId('order-to-ship-ORD-0010').click();
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('4');
    await page.getByTestId('nav-route').click();
    await expect(page.getByTestId('route-page')).toBeVisible();
    await expect(page.getByTestId('route-stop-ORD-0010')).toBeVisible();
    await expect(page.locator('[data-testid^="route-stop-ORD-"]')).toHaveCount(4);
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '4 of 4 stops selected',
    );
  });

  test('delivering every routable To Ship order reveals the empty state linking to transactions', async ({
    page,
  }) => {
    await openRoutePage(page);
    await page.getByTestId('optimize-route').click();
    await expect(page.getByTestId('route-summary')).toBeVisible();

    for (const id of ['ORD-0006', 'ORD-0007', 'ORD-0008', 'ORD-0009']) {
      await page.getByTestId(`route-marker-${id}`).click();
      await expect(page.getByTestId('route-popup-order')).toHaveText(id);
      await page.getByTestId(`route-mark-delivered-${id}`).click();
      const dialog = page.getByRole('dialog', {
        name: `Mark order ${id} as delivered?`,
      });
      await expect(dialog).toBeVisible();
      await page.getByTestId('confirm-deliver-order').click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByTestId(`route-stop-${id}`)).toHaveCount(0);
    }

    const empty = page.getByTestId('route-empty');
    await expect(empty).toBeVisible();
    await expect(page.getByTestId('route-stops')).toHaveCount(0);
    await expect(page.getByTestId('optimize-route')).toHaveCount(0);
    await expect(page.getByTestId('route-map')).toHaveCount(0);
    await expect(page.getByTestId('route-summary')).toHaveCount(0);
    const link = page.getByTestId('route-empty-transactions-link');
    await expect(link).toHaveAttribute('href', '#/dashboard/transactions');
    await link.click();
    await expect(page).toHaveURL(/#\/dashboard\/transactions/);
    await expect(page.getByTestId('transactions-page')).toBeVisible();
  });

  test('excludes legacy no-pin To Ship orders and shows the empty state when none are routable', async ({
    page,
  }) => {
    await openRoutePage(page);
    const orders = await readOrders(page);
    const template = orders.find((order) => order.id === 'ORD-0006');
    expect(template).toBeTruthy();
    const legacy: Record<string, unknown> = {
      ...template,
      id: 'ORD-0099',
      status: 'To Ship',
      customerName: 'Legacy Customer',
      customerEmail: 'legacy@example.com',
    };
    delete legacy.city;
    delete legacy.province;
    delete legacy.latitude;
    delete legacy.longitude;
    await writeOrders(page, [...orders, legacy]);
    await page.reload();
    await expect(page.getByTestId('route-page')).toBeVisible();

    await expect(page.locator('[data-testid^="route-stop-ORD-"]')).toHaveCount(4);
    await expect(page.getByTestId('route-stop-ORD-0099')).toHaveCount(0);
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '4 of 4 stops selected',
    );

    const updated = (await readOrders(page)).map((order) =>
      ['ORD-0006', 'ORD-0007', 'ORD-0008', 'ORD-0009'].includes(
        String(order.id),
      )
        ? { ...order, status: 'Delivered' }
        : order,
    );
    await writeOrders(page, updated);
    await page.reload();
    await expect(page.getByTestId('route-empty')).toBeVisible();
    await expect(page.getByTestId('route-stops')).toHaveCount(0);
    await expect(page.getByTestId('optimize-route')).toHaveCount(0);
    await expect(page.getByTestId('route-map')).toHaveCount(0);
    await expect(page.getByTestId('route-empty-transactions-link')).toHaveAttribute(
      'href',
      '#/dashboard/transactions',
    );
  });

  test('reports stale order transitions, refreshes stops, and recovers', async ({
    page,
  }) => {
    await openRoutePage(page);
    await page.getByTestId('optimize-route').click();
    await expect(page.getByTestId('route-summary')).toBeVisible();
    await page.getByTestId('route-marker-ORD-0006').click();
    await page.getByTestId('route-mark-delivered-ORD-0006').click();
    const dialog = page.getByRole('dialog', {
      name: 'Mark order ORD-0006 as delivered?',
    });
    await expect(dialog).toBeVisible();

    // Simulate the same order being delivered elsewhere before confirmation.
    const orders = await readOrders(page);
    await writeOrders(
      page,
      orders.map((order) =>
        order.id === 'ORD-0006' ? { ...order, status: 'Delivered' } : order,
      ),
    );
    await page.getByTestId('confirm-deliver-order').click();
    await expect(dialog).toHaveCount(0);

    const error = page.getByTestId('route-error');
    await expect(error).toBeVisible();
    await expect(error).toHaveAttribute('role', 'alert');
    await expect(page.getByTestId('route-stop-ORD-0006')).toHaveCount(0);
    await expect(page.locator('[data-testid^="route-stop-ORD-"]')).toHaveCount(3);
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '3 of 3 stops selected',
    );
    await expect(page.locator('[data-testid^="route-marker-ORD-"]')).toHaveCount(3);
    await expect(page.getByTestId('route-marker-ORD-0006')).toHaveCount(0);
  });

  test('optimizes twelve stops across the service cities in under one second', async ({
    page,
  }) => {
    await openRoutePage(page);
    const orders = await readOrders(page);
    const template = orders.find((order) => order.id === 'ORD-0006');
    expect(template).toBeTruthy();
    const extraCities: Array<[string, string, string, number, number]> = [
      ['Batangas City', 'Batangas', 'ORD-0013', 13.72245, 121.10238],
      ['Tanauan City', 'Batangas', 'ORD-0014', 14.09315, 121.0986],
      ['Nasugbu', 'Batangas', 'ORD-0015', 14.23618, 120.59127],
      ['Imus City', 'Cavite', 'ORD-0016', 14.39813, 120.9333],
      ['Tagaytay City', 'Cavite', 'ORD-0017', 14.11712, 120.96544],
      ['Lucena City', 'Quezon', 'ORD-0018', 13.93624, 121.61578],
      ['Cainta', 'Rizal', 'ORD-0019', 14.58303, 121.11698],
      ['Tanay', 'Rizal', 'ORD-0020', 14.58642, 121.35561],
    ];
    const extraOrders = extraCities.map(
      ([city, province, id, latitude, longitude]) => ({
        ...template,
        id,
        status: 'To Ship',
        customerName: `Route Customer ${id}`,
        customerEmail: `route.${id.toLowerCase()}@example.com`,
        address: `${id} Delivery Road, ${city}`,
        city,
        province,
        latitude,
        longitude,
      }),
    );
    await writeOrders(page, [...orders, ...extraOrders]);
    await page.reload();
    await expect(page.getByTestId('route-page')).toBeVisible();
    await expect(page.locator('[data-testid^="route-stop-ORD-"]')).toHaveCount(12);
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '12 of 12 stops selected',
    );

    const started = Date.now();
    await page.getByTestId('optimize-route').click();
    await expect(page.getByTestId('route-summary')).toBeVisible({ timeout: 1500 });
    const elapsed = Date.now() - started;
    expect(elapsed).toBeLessThan(1000);
    await expect(page.locator('[data-testid^="route-marker-ORD-"]')).toHaveCount(12);
    await expect(page.getByTestId('route-polyline')).toBeVisible();
    expect((await markerNumbers(page)).sort((a, b) => Number(a) - Number(b))).toEqual(
      Array.from({ length: 12 }, (_, index) => String(index + 1)),
    );
  });
});
