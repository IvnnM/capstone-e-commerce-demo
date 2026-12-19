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

export const GENERIC_LOGIN_ERROR =
  'Invalid credentials. Use the demo account shown below.';
export const STORAGE_LOGIN_ERROR =
  'Your session could not be saved in this browser.';

export async function gotoLogin(page: Page): Promise<void> {
  await page.goto('/#/login');
  await expect(page.getByTestId('login-submit')).toBeVisible();
}

interface SignInOptions {
  email?: string;
  password?: string;
}

export async function fillLoginForm(
  page: Page,
  account: { email: string; password: string },
  options: SignInOptions = {},
): Promise<void> {
  await page.getByTestId('login-email').fill(options.email ?? account.email);
  await page.getByTestId('login-password').fill(options.password ?? account.password);
}

export async function signIn(
  page: Page,
  account: typeof CUSTOMER | typeof PERSONNEL = CUSTOMER,
  options: SignInOptions = {},
): Promise<void> {
  await gotoLogin(page);
  await fillLoginForm(page, account, options);
  await page.getByTestId('login-submit').click();
}

export async function signInAsPersonnel(page: Page): Promise<void> {
  await signIn(page, CUSTOMER);
  await page.getByTestId('role-switch').selectOption('Personnel');
  await expect(page).toHaveURL(/#\/dashboard$/);
}

export async function chooseCheckoutCity(
  page: Page,
  cityId = 'batangas-city',
): Promise<void> {
  const select = page.getByTestId('checkout-city');
  await expect(select).toBeVisible();
  await select.selectOption(cityId);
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

/**
 * Clicks a point inside a rendered Leaflet vector path by scanning the
 * path's bounding box for coordinates where it is the topmost element.
 */
export async function clickMapPolygon(
  page: Page,
  testId: string,
): Promise<void> {
  const target = page.getByTestId(testId).first();
  await target.scrollIntoViewIfNeeded();
  const result = await target.evaluate((element) => {
    let rect = element.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) {
      const centerY = window.scrollY + rect.top + rect.height / 2;
      window.scrollTo(0, Math.max(0, centerY - window.innerHeight / 2));
      rect = element.getBoundingClientRect();
    }
    const steps = 24;
    const hits = new Map<string, number>();
    const describe = (node: Element | null): string => {
      if (!node) return 'null';
      const id = node.getAttribute('data-testid');
      return `${node.tagName.toLowerCase()}${id ? `[${id}]` : ''}.${(node.getAttribute('class') ?? '').split(' ').join('.')}`;
    };
    for (let row = 1; row < steps; row += 1) {
      for (let column = 1; column < steps; column += 1) {
        const x = rect.left + (rect.width * column) / steps;
        const y = rect.top + (rect.height * row) / steps;
        const hit = document.elementFromPoint(x, y);
        const key = describe(hit);
        hits.set(key, (hits.get(key) ?? 0) + 1);
        if (hit === element || (hit !== null && element.contains(hit))) {
          return { point: { x, y }, debug: null };
        }
      }
    }
    return {
      point: null,
      debug: {
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        scrollY: window.scrollY,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        pointerEvents: getComputedStyle(element).pointerEvents,
        display: getComputedStyle(element).display,
        visibility: getComputedStyle(element).visibility,
        hits: Object.fromEntries(hits),
      },
    };
  });
  if (!result.point) {
    throw new Error(
      `No clickable point found for ${testId}: ${JSON.stringify(result.debug)}`,
    );
  }
  await page.mouse.click(result.point.x, result.point.y);
}
