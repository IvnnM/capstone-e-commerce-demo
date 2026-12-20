import { expect, test, type Page } from '@playwright/test';
import { CUSTOMER, signIn } from './helpers';

const NO_CITY_ERROR = 'Select a city before placing your order.';
const NON_SERVICE_ERROR =
  'Delivery point must be inside one of the listed service cities.';
const OUTSIDE_ERROR =
  'Delivery point must be inside the service area (Batangas, Cavite, Laguna, Quezon, or Rizal).';

const EXPECTED_GROUPS: Array<{
  province: string;
  cities: Array<[string, string]>;
}> = [
  {
    province: 'Batangas',
    cities: [
      ['batangas-city', 'Batangas City'],
      ['lipa-city', 'Lipa City'],
      ['tanauan-city', 'Tanauan City'],
      ['nasugbu', 'Nasugbu'],
    ],
  },
  {
    province: 'Cavite',
    cities: [
      ['dasmarinas-city', 'Dasmariñas City'],
      ['imus-city', 'Imus City'],
      ['tagaytay-city', 'Tagaytay City'],
      ['kawit', 'Kawit'],
    ],
  },
  {
    province: 'Laguna',
    cities: [
      ['calamba-city', 'Calamba City'],
      ['santa-rosa-city', 'Santa Rosa City'],
      ['binan-city', 'Biñan City'],
      ['san-pablo-city', 'San Pablo City'],
    ],
  },
  {
    province: 'Quezon',
    cities: [
      ['lucena-city', 'Lucena City'],
      ['tayabas-city', 'Tayabas City'],
      ['lucban', 'Lucban'],
      ['atimonan', 'Atimonan'],
    ],
  },
  {
    province: 'Rizal',
    cities: [
      ['antipolo-city', 'Antipolo City'],
      ['cainta', 'Cainta'],
      ['taytay', 'Taytay'],
      ['tanay', 'Tanay'],
    ],
  },
];

/** A stable interior point of General Trias (Cavite), not a service city. */
const GENERAL_TRIAS = { lat: 14.30545, lng: 120.92294 };
/** A stable point outside all five bundled provinces, east of Lucena City. */
const OUTSIDE_REGION = { lat: 13.91625, lng: 121.68101 };
const BINAN_CENTER = { lat: 14.3065, lng: 121.06518 };
const DASMARINAS_CENTER = { lat: 14.31876, lng: 120.96414 };

interface MapState {
  centerLat: number;
  centerLng: number;
  zoom: number;
  pinLat: number | null;
  pinLng: number | null;
  width: number;
  height: number;
  x: number;
  y: number;
}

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

async function trackGeolocation(
  page: Page,
  position: { latitude: number; longitude: number },
): Promise<void> {
  await page.addInitScript((coords) => {
    const calls = { getCurrentPosition: 0, watchPosition: 0 };
    (window as unknown as { __geo?: typeof calls }).__geo = calls;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success: (result: unknown) => void) => {
          calls.getCurrentPosition += 1;
          success({
            coords: { latitude: coords.latitude, longitude: coords.longitude },
          });
        },
        watchPosition: () => {
          calls.watchPosition += 1;
          return 1;
        },
        clearWatch: () => undefined,
      },
    });
  }, position);
}

async function openCheckout(page: Page): Promise<void> {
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

async function readOrders(page: Page): Promise<Array<Record<string, unknown>>> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('cec:v1:orders');
    return raw ? (JSON.parse(raw) as Array<Record<string, unknown>>) : [];
  });
}

async function readMapState(page: Page): Promise<MapState> {
  const map = page.getByTestId('checkout-pin-map');
  await map.scrollIntoViewIfNeeded();
  await expect(map).toHaveAttribute('data-map-ready', 'true');
  const data = await map.evaluate((element) => {
    const attrs = (element as HTMLElement).dataset;
    const rect = element.getBoundingClientRect();
    return {
      centerLat: attrs.centerLat ?? '',
      centerLng: attrs.centerLng ?? '',
      zoom: attrs.zoom ?? '',
      pinLat: attrs.pinLat ?? '',
      pinLng: attrs.pinLng ?? '',
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height,
    };
  });
  return {
    centerLat: Number(data.centerLat),
    centerLng: Number(data.centerLng),
    zoom: Number(data.zoom),
    pinLat: data.pinLat === '' ? null : Number(data.pinLat),
    pinLng: data.pinLng === '' ? null : Number(data.pinLng),
    x: data.x,
    y: data.y,
    width: data.width,
    height: data.height,
  };
}

function projectToPage(
  state: MapState,
  target: { lat: number; lng: number },
): { x: number; y: number } {
  const worldSize = 256 * 2 ** state.zoom;
  const project = (lat: number, lng: number): [number, number] => {
    const x = ((lng + 180) / 360) * worldSize;
    const sin = Math.sin((lat * Math.PI) / 180);
    const y =
      (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * worldSize;
    return [x, y];
  };
  const [cx, cy] = project(state.centerLat, state.centerLng);
  const [tx, ty] = project(target.lat, target.lng);
  return {
    x: state.x + state.width / 2 + (tx - cx),
    y: state.y + state.height / 2 + (ty - cy),
  };
}

async function clickMapAt(
  page: Page,
  target: { lat: number; lng: number },
): Promise<void> {
  const state = await readMapState(page);
  const point = projectToPage(state, target);
  expect(point.x).toBeGreaterThan(state.x + 4);
  expect(point.x).toBeLessThan(state.x + state.width - 4);
  expect(point.y).toBeGreaterThan(state.y + 4);
  expect(point.y).toBeLessThan(state.y + state.height - 4);
  await page.mouse.click(point.x, point.y);
}

async function dragPinTo(
  page: Page,
  target: { lat: number; lng: number },
): Promise<void> {
  const marker = page.getByTestId('checkout-pin-marker');
  const state = await readMapState(page);
  const markerBox = await marker.boundingBox();
  expect(markerBox).toBeTruthy();
  if (!markerBox) return;
  const point = projectToPage(state, target);
  await page.mouse.move(
    markerBox.x + markerBox.width / 2,
    markerBox.y + markerBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(point.x, point.y, { steps: 14 });
  await page.mouse.up();
}

async function expectPinNear(
  page: Page,
  target: { lat: number; lng: number },
  tolerance = 0.002,
): Promise<void> {
  const map = page.getByTestId('checkout-pin-map');
  await expect
    .poll(async () => {
      const state = await readMapState(page);
      return state.pinLat !== null && state.pinLng !== null
        ? Math.abs(state.pinLat - target.lat) <= tolerance &&
            Math.abs(state.pinLng - target.lng) <= tolerance
        : false;
    })
    .toBe(true);
  await expect(map).toBeVisible();
}

test.describe('US5 — Checkout delivery pin', () => {
  test('groups 20 service cities in five optgroups and blocks submission without a city', async ({
    page,
  }) => {
    await openCheckout(page);

    const select = page.getByTestId('checkout-city');
    await expect(select).toBeVisible();
    await expect(select).toHaveValue('');
    await expect(select).toHaveAttribute('required', '');
    await expect(select).toHaveAccessibleName('City');

    const options = await select.locator('option').evaluateAll((elements) =>
      elements.map((element) => ({
        value: (element as HTMLOptionElement).value,
        text: element.textContent?.trim() ?? '',
        disabled: (element as HTMLOptionElement).disabled,
      })),
    );
    expect(options).toHaveLength(21);
    expect(options[0]).toEqual({
      value: '',
      text: 'Select a city',
      disabled: true,
    });
    expect(options.slice(1).map((option) => option.value)).toEqual(
      EXPECTED_GROUPS.flatMap((group) => group.cities.map(([id]) => id)),
    );

    const groups = await select.locator('optgroup').evaluateAll((elements) =>
      elements.map((group) => ({
        label: group.getAttribute('label') ?? '',
        options: Array.from(group.querySelectorAll('option')).map((option) => ({
          value: (option as HTMLOptionElement).value,
          text: option.textContent?.trim() ?? '',
        })),
      })),
    );
    expect(groups).toEqual(
      EXPECTED_GROUPS.map((group) => ({
        label: group.province,
        options: group.cities.map(([value, text]) => ({ value, text })),
      })),
    );

    await expect(page.getByTestId('checkout-pin-marker')).toHaveCount(0);
    await expect(page.getByTestId('checkout-pin-summary')).toHaveText(
      'No delivery point selected',
    );
    await expect(
      page.locator('[data-testid^="pin-city-polygon-"]'),
    ).toHaveCount(228);

    await page.getByTestId('checkout-phone').fill('0917 555 0100');
    await page.getByTestId('checkout-address').fill('12 Cathedral Rd, Batangas');
    const before = await readOrders(page);
    expect(before).toHaveLength(12);

    await page.getByTestId('place-order').click();
    const error = page.getByTestId('checkout-city-error');
    await expect(error).toBeVisible();
    await expect(error).toHaveAttribute('role', 'alert');
    await expect(error).toHaveText(NO_CITY_ERROR);
    await expect(select).toBeFocused();
    await expect(select).toHaveAttribute('aria-describedby', 'checkout-city-error');
    await expect(select).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByTestId('order-confirmation')).toHaveCount(0);
    await expect(page).toHaveURL(/#\/checkout$/);
    expect(await readOrders(page)).toEqual(before);
  });

  test('selecting a city drops a center pin; map clicks sync cities and reject non-service points', async ({
    page,
  }) => {
    await openCheckout(page);
    const select = page.getByTestId('checkout-city');
    const error = page.getByTestId('checkout-city-error');
    const summary = page.getByTestId('checkout-pin-summary');
    const map = page.getByTestId('checkout-pin-map');

    await page.getByTestId('checkout-phone').fill('0917 555 0100');
    await page
      .getByTestId('checkout-address')
      .fill('88 Aguinaldo Hwy, Dasmariñas');
    await page.getByTestId('place-order').click();
    await expect(error).toHaveText(NO_CITY_ERROR);

    await select.selectOption('dasmarinas-city');
    await expect(error).toHaveCount(0);
    await expect(select).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByTestId('checkout-pin-marker')).toBeVisible();
    await expect(summary).toHaveText(
      'Dasmariñas City, Cavite · 14.31876, 120.96414',
    );
    await expectPinNear(page, DASMARINAS_CENTER, 0.0001);
    const state = await readMapState(page);
    expect(Math.abs(state.centerLat - DASMARINAS_CENTER.lat)).toBeLessThan(0.001);
    expect(Math.abs(state.centerLng - DASMARINAS_CENTER.lng)).toBeLessThan(0.001);
    expect(state.zoom).toBeGreaterThanOrEqual(11);
    expect(state.zoom).toBeLessThanOrEqual(12);
    await expect(map).toHaveAttribute('data-pin-lat', /^\d+\.\d+$/);
    await expect(page.getByTestId('checkout-pin-marker')).toHaveCount(1);

    // Clicking inside Biñan City moves the pin and syncs the dropdown.
    await clickMapAt(page, BINAN_CENTER);
    await expect(select).toHaveValue('binan-city');
    await expectPinNear(page, BINAN_CENTER);
    await expect(summary).toContainText('Biñan City, Laguna · ');
    await expect(error).toHaveCount(0);

    // Clicking a non-service municipality keeps the pin there, shows an error,
    // keeps the last valid dropdown selection, and blocks checkout.
    await clickMapAt(page, GENERAL_TRIAS);
    await expectPinNear(page, GENERAL_TRIAS);
    await expect(error).toBeVisible();
    await expect(error).toHaveText(NON_SERVICE_ERROR);
    await expect(select).toHaveValue('binan-city');
    await expect(summary).not.toContainText('Biñan City');
    await expect(page.getByTestId('checkout-pin-marker')).toBeVisible();

    const before = await readOrders(page);
    await page.getByTestId('place-order').click();
    await expect(error).toHaveText(NON_SERVICE_ERROR);
    await expect(select).toBeFocused();
    await expect(page.getByTestId('order-confirmation')).toHaveCount(0);
    expect(await readOrders(page)).toEqual(before);

    // Reselecting the city resets the pin to its center and clears the error.
    await select.selectOption('binan-city');
    await expect(error).toHaveCount(0);
    await expect(summary).toHaveText('Biñan City, Laguna · 14.30650, 121.06518');
    await expectPinNear(page, BINAN_CENTER, 0.0001);
    const recentered = await readMapState(page);
    expect(Math.abs(recentered.centerLat - BINAN_CENTER.lat)).toBeLessThan(0.001);
    expect(Math.abs(recentered.centerLng - BINAN_CENTER.lng)).toBeLessThan(0.001);
  });

  test('drags the pin into another service city and rejects drags outside the region', async ({
    page,
  }) => {
    await openCheckout(page);
    const select = page.getByTestId('checkout-city');
    const error = page.getByTestId('checkout-city-error');
    const summary = page.getByTestId('checkout-pin-summary');

    await select.selectOption('dasmarinas-city');
    await expect(page.getByTestId('checkout-pin-marker')).toBeVisible();
    await expect(summary).toHaveText(
      'Dasmariñas City, Cavite · 14.31876, 120.96414',
    );

    // Drag the pin into Biñan City: coordinates follow the drop and dropdown syncs.
    await dragPinTo(page, BINAN_CENTER);
    await expect(select).toHaveValue('binan-city');
    await expectPinNear(page, BINAN_CENTER);
    await expect(summary).toContainText('Biñan City, Laguna · ');
    await expect(error).toHaveCount(0);

    // Select Lucena City to center the map, then drag the pin into open water
    // outside the five provinces.
    await select.selectOption('lucena-city');
    await expect(summary).toHaveText('Lucena City, Quezon · 13.93624, 121.61578');
    await dragPinTo(page, OUTSIDE_REGION);
    await expectPinNear(page, OUTSIDE_REGION);
    await expect(error).toBeVisible();
    await expect(error).toHaveAttribute('role', 'alert');
    await expect(error).toHaveText(OUTSIDE_ERROR);
    await expect(select).toHaveValue('lucena-city');
    await expect(summary).not.toContainText('Lucena City');
    await expect(page.getByTestId('checkout-pin-marker')).toBeVisible();

    await page.getByTestId('checkout-phone').fill('0917 555 0100');
    await page
      .getByTestId('checkout-address')
      .fill('3 Quezon Ave, Lucena City');
    const before = await readOrders(page);
    await page.getByTestId('place-order').click();
    await expect(error).toHaveText(OUTSIDE_ERROR);
    await expect(select).toBeFocused();
    await expect(page.getByTestId('order-confirmation')).toHaveCount(0);
    expect(await readOrders(page)).toEqual(before);

    // Reselecting Lucena City restores the valid center pin.
    await select.selectOption('lucena-city');
    await expect(error).toHaveCount(0);
    await expectPinNear(page, { lat: 13.93624, lng: 121.61578 }, 0.0001);
    await expect(summary).toHaveText('Lucena City, Quezon · 13.93624, 121.61578');
  });

  test('places an order with saved city/province/coordinates and shows it in Transactions and Route', async ({
    page,
  }) => {
    await openCheckout(page);
    const select = page.getByTestId('checkout-city');
    await select.selectOption('batangas-city');
    await expect(page.getByTestId('checkout-delivery-fee')).toHaveText('₱50');
    await expect(page.getByTestId('checkout-pin-summary')).toHaveText(
      'Batangas City, Batangas · 13.72245, 121.10238',
    );
    await page.getByTestId('checkout-phone').fill('0917 555 0142');
    await page
      .getByTestId('checkout-address')
      .fill('22 P. Burgos St, Batangas City');
    await page.getByTestId('checkout-note').fill('Call on arrival');
    await page.getByTestId('place-order').click();

    const confirmation = page.getByTestId('order-confirmation');
    await expect(confirmation).toBeVisible();
    await expect(page.getByTestId('order-id')).toHaveText('ORD-0013');
    await expect(page.getByTestId('order-status')).toHaveText('Pending');
    await expect(page.getByTestId('confirmation-city')).toHaveText(
      'Batangas City',
    );
    await expect(page.getByTestId('confirmation-province')).toHaveText(
      'Batangas',
    );
    await expect(page.getByTestId('confirmation-total')).toHaveText('₱400');
    await expect(confirmation).toContainText('22 P. Burgos St, Batangas City');

    const stored = await page.evaluate(() => ({
      orders: JSON.parse(
        localStorage.getItem('cec:v1:orders') ?? '[]',
      ) as Array<Record<string, unknown>>,
      cart: JSON.parse(localStorage.getItem('cec:v1:cart') ?? '[]') as unknown[],
    }));
    expect(stored.orders).toHaveLength(13);
    expect(stored.orders.find((order) => order.id === 'ORD-0013')).toMatchObject({
      id: 'ORD-0013',
      status: 'Pending',
      city: 'Batangas City',
      province: 'Batangas',
      latitude: 13.72245,
      longitude: 121.10238,
      subtotal: 350,
      deliveryFee: 50,
      total: 400,
      address: '22 P. Burgos St, Batangas City',
      note: 'Call on arrival',
    });
    expect(stored.cart).toEqual([]);

    // Customer sees the order and switches to Personnel.
    await page.getByTestId('view-orders').click();
    await expect(page).toHaveURL(/#\/orders$/);
    await expect(page.getByTestId('order-ORD-0013')).toBeVisible();
    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);

    await page.getByTestId('nav-transactions').click();
    await expect(page.getByTestId('transactions-page')).toBeVisible();
    await expect(page.getByTestId('transaction-order-ORD-0013')).toBeVisible();
    await expect(page.getByTestId('order-location-ORD-0013')).toHaveText(
      'Batangas City, Batangas',
    );

    await page.getByTestId('order-to-ship-ORD-0013').click();
    await expect(page.getByTestId('tab-count-to-ship')).toHaveText('5');

    await page.getByTestId('nav-route').click();
    await expect(page.getByTestId('route-page')).toBeVisible();
    await expect(page.getByTestId('route-stop-ORD-0013')).toBeVisible();
    await expect(page.getByTestId('route-selected-count')).toHaveText(
      '5 of 5 stops selected',
    );
    await page.getByTestId('optimize-route').click();
    await expect(page.getByTestId('route-summary')).toBeVisible();
    await expect(page.getByTestId('route-marker-ORD-0013')).toBeVisible();
  });

  test('completes checkout using only the keyboard and the default city-center pin', async ({
    page,
  }) => {
    await openCheckout(page);

    await page.getByTestId('checkout-phone').focus();
    await page.keyboard.type('0917 555 0111');
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('checkout-address')).toBeFocused();
    await page.keyboard.type('9 Rizal Ave, Batangas City');
    await page.keyboard.press('Tab');
    const select = page.getByTestId('checkout-city');
    await expect(select).toBeFocused();

    // Keyboard selection of the first city (Batangas City).
    await page.keyboard.press('ArrowDown');
    await expect(select).toHaveValue('batangas-city');
    await expect(page.getByTestId('checkout-pin-marker')).toBeVisible();
    await expect(page.getByTestId('checkout-pin-summary')).toHaveText(
      'Batangas City, Batangas · 13.72245, 121.10238',
    );
    await expect(page.getByTestId('checkout-city-error')).toHaveCount(0);

    await page.keyboard.press('Tab');
    await expect(page.getByTestId('checkout-note')).toBeFocused();
    await page.keyboard.type('Leave at reception');
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('payment-cod')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('place-order')).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page.getByTestId('order-confirmation')).toBeVisible();
    await expect(page.getByTestId('order-id')).toHaveText('ORD-0013');
    await expect(page.getByTestId('confirmation-city')).toHaveText(
      'Batangas City',
    );
    await expect(page.getByTestId('confirmation-province')).toHaveText(
      'Batangas',
    );
    await expect(page.getByTestId('confirmation-total')).toHaveText('₱400');
  });

  test('renders bundled polygons and the pin offline while external requests are blocked', async ({
    page,
  }) => {
    const errors = collectAppErrors(page);
    await blockExternalRequests(page);
    await openCheckout(page);

    await expect(
      page.locator('[data-testid^="pin-city-polygon-"]'),
    ).toHaveCount(228);
    const select = page.getByTestId('checkout-city');
    await select.selectOption('tagaytay-city');
    await expect(page.getByTestId('checkout-pin-marker')).toBeVisible();
    await expect(page.getByTestId('checkout-pin-summary')).toHaveText(
      'Tagaytay City, Cavite · 14.11712, 120.96544',
    );
    await expectPinNear(page, { lat: 14.11712, lng: 120.96544 }, 0.0001);
    await expect(page.getByTestId('checkout-pin-map')).toHaveAttribute(
      'data-map-ready',
      'true',
    );
    expect(errors).toEqual([]);
  });

  test('search for a service city sets pin and selects city', async ({ page }) => {
    const errors = collectAppErrors(page);
    await blockExternalRequests(page);
    await openCheckout(page);

    await page.getByTestId('checkout-pin-search').fill('Lipa City');
    await page.getByTestId('checkout-pin-search-submit').click();
    await expect(page.getByTestId('checkout-pin-marker')).toBeVisible();
    await expect(page.getByTestId('checkout-city')).toHaveValue('lipa-city');
    await expect(page.getByTestId('checkout-pin-summary')).toHaveText(
      'Lipa City, Batangas · 13.94173, 121.17477',
    );
    expect(errors).toEqual([]);
  });

  test('search for a non-existent city shows error and keeps no pin', async ({ page }) => {
    const errors = collectAppErrors(page);
    await blockExternalRequests(page);
    await openCheckout(page);

    await page.getByTestId('checkout-pin-search').fill('NonExistent City');
    await page.getByTestId('checkout-pin-search-submit').click();
    await expect(page.getByTestId('checkout-city-error')).toHaveText(
      'No service city matches "NonExistent City".',
    );
    await expect(page.getByTestId('checkout-pin-marker')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('use my current location sets pin inside a service city', async ({ page }) => {
    await trackGeolocation(page, {
      latitude: 14.11712,
      longitude: 120.96544,
    });
    const errors = collectAppErrors(page);
    await blockExternalRequests(page);
    await openCheckout(page);

    await page.getByTestId('checkout-pin-use-location').click();
    await expect(page.getByTestId('checkout-pin-marker')).toBeVisible();
    await expect(page.getByTestId('checkout-city')).toHaveValue('tagaytay-city');
    await expect(page.getByTestId('checkout-pin-summary')).toHaveText(
      'Tagaytay City, Cavite · 14.11712, 120.96544',
    );
    expect(errors).toEqual([]);
  });
});
