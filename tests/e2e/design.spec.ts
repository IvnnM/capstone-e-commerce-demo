import { expect, test } from '@playwright/test';
import { computedStyle, CUSTOMER, gotoLogin, signIn } from './helpers';

test.describe('US5 — recognizable CAPSTONE design', () => {
  test('login card matches the real CAPSTONE customer/personnel login styling', async ({
    page,
  }) => {
    await gotoLogin(page);

    const loginPage = page.locator('.login-page');
    const card = page.locator('.login-container');
    const back = page.locator('.back-button');
    const button = page.locator('.btn-login');
    const toggle = page.locator('.password-toggle');
    const label = page.locator('label[for="login-email"]');

    expect(await computedStyle(loginPage, 'background-color')).toBe('rgb(240, 240, 240)');
    expect(await computedStyle(loginPage, 'font-family')).toContain('Arial');

    expect(await computedStyle(card, 'background-color')).toBe('rgb(255, 255, 255)');
    expect(await computedStyle(card, 'max-width')).toBe('400px');
    expect(await computedStyle(card, 'border-radius')).toBe('8px');
    expect(await computedStyle(card, 'position')).toBe('relative');
    expect(await computedStyle(card, 'padding')).toBe('20px');

    expect(await computedStyle(back, 'position')).toBe('absolute');
    expect(await computedStyle(back, 'top')).toBe('20px');
    expect(await computedStyle(back, 'left')).toBe('20px');

    expect(await computedStyle(page.locator('.login-container h2'), 'text-align')).toBe(
      'center',
    );
    expect(await computedStyle(label, 'font-weight')).toBe('700');

    expect(await computedStyle(button, 'background-color')).toBe('rgb(0, 123, 255)');
    expect(await computedStyle(button, 'color')).toBe('rgb(255, 255, 255)');
    expect(await computedStyle(button, 'width')).toBe(
      `${await card.evaluate((element) => (element as HTMLElement).clientWidth - 40)}px`,
    );

    expect(await computedStyle(toggle, 'position')).toBe('absolute');
    expect(await computedStyle(toggle, 'right')).toBe('10px');
    const toggleBox = await toggle.boundingBox();
    const passwordBox = await page.getByTestId('login-password').boundingBox();
    expect(toggleBox).not.toBeNull();
    expect(passwordBox).not.toBeNull();
    if (toggleBox && passwordBox) {
      expect(toggleBox.x + toggleBox.width).toBeGreaterThan(passwordBox.x + passwordBox.width - 12);
      expect(toggleBox.y).toBeGreaterThanOrEqual(passwordBox.y);
      expect(toggleBox.y + toggleBox.height).toBeLessThanOrEqual(
        passwordBox.y + passwordBox.height,
      );
    }

    await expect(page.getByText('Forgot Password?')).toHaveCount(0);
    await expect(page.getByText('Register here')).toHaveCount(0);
  });

  test('landing reproduces the real index.php navbar, hero, and product image grid', async ({
    page,
  }) => {
    await page.goto('/#/');
    const landing = page.locator('.landing-page');
    await expect(landing).toBeVisible();

    const landingBg = await computedStyle(landing, 'background-image');
    expect(landingBg).toContain('linear-gradient');
    expect(landingBg).toContain('rgb(0, 51, 102)');
    expect(await computedStyle(landing, 'font-family')).toContain('Inter');

    const navbar = page.locator('.landing-page .navbar');
    expect(await computedStyle(navbar, 'position')).toBe('fixed');
    expect(await computedStyle(navbar, 'background-color')).toBe('rgba(0, 0, 0, 0.4)');

    const brand = page.locator('.landing-page .navbar-brand');
    await expect(brand).toHaveText('DKAT Store.');
    expect(await computedStyle(brand, 'font-size')).toBe('28.8px');
    expect(await computedStyle(brand, 'font-weight')).toBe('700');
    expect(await computedStyle(brand, 'color')).toBe('rgb(255, 255, 255)');
    expect(await computedStyle(brand.locator('span'), 'color')).toBe('rgb(23, 230, 230)');

    await expect(page.getByTestId('staff-login')).toHaveCount(0);

    const heroTitle = page.locator('.hero-title');
    expect(await computedStyle(heroTitle, 'font-size')).toBe('56px');
    expect(await computedStyle(heroTitle, 'font-weight')).toBe('700');
    expect(await computedStyle(heroTitle, 'color')).toBe('rgb(255, 255, 255)');
    const heroSpan = heroTitle.locator('span');
    expect(await computedStyle(heroSpan, 'color')).toBe('rgb(23, 230, 230)');
    expect(await computedStyle(heroSpan, 'display')).toBe('block');
    expect(await computedStyle(heroSpan, 'font-size')).toBe('40px');

    const cta = page.getByTestId('landing-cta');
    expect(await computedStyle(cta, 'background-image')).toContain('linear-gradient');
    expect(await computedStyle(cta, 'border-radius')).toBe('30px');

    const cards = page.locator('[data-testid="landing-product-grid"] .image-card');
    await expect(cards).toHaveCount(4);
    expect(await computedStyle(cards.first(), 'border-radius')).toBe('15px');
    expect(await computedStyle(cards.first(), 'background-color')).toBe(
      'rgba(255, 255, 255, 0.1)',
    );

    const images = page.locator('[data-testid="landing-product-grid"] img');
    const loaded = await images.evaluateAll((elements) =>
      elements.map((element) => {
        const img = element as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      }),
    );
    expect(loaded).toEqual([true, true, true, true]);
    await expect(page.locator('script[src^="http"], link[href^="http"]')).toHaveCount(0);
  });

  test('shop catalog uses the real customer storefront chrome', async ({ page }) => {
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);

    const shop = page.locator('.shop-page');
    await expect(shop).toBeVisible();
    expect(await computedStyle(shop, 'background-image')).toContain('linear-gradient');
    expect(await computedStyle(shop, 'background-image')).toContain('rgb(0, 51, 102)');
    expect(await computedStyle(shop, 'font-family')).toContain('Inter');

    const navbar = page.locator('.shop-page .custom-navbar');
    await expect(navbar).toBeVisible();
    expect(await computedStyle(navbar, 'position')).toBe('fixed');
    expect(await computedStyle(navbar, 'background-color')).toBe('rgba(0, 0, 0, 0.4)');
    expect(await computedStyle(navbar, 'backdrop-filter')).toBe('blur(10px)');

    const brand = navbar.locator('.navbar-brand');
    await expect(brand).toHaveText('DKAT Store.');
    expect(await computedStyle(brand, 'color')).toBe('rgb(255, 255, 255)');
    expect(await computedStyle(brand, 'font-size')).toBe('28.8px');
    expect(await computedStyle(brand, 'font-weight')).toBe('700');
    expect(await computedStyle(brand.locator('span'), 'color')).toBe('rgb(23, 230, 230)');

    const identity = page.getByTestId('signed-in-user');
    await expect(identity).toBeVisible();
    await expect(identity).toContainText('Demo Customer');
    await expect(identity).toContainText('Customer');
    await expect(page.getByTestId('role-switch')).toBeVisible();
    await expect(page.getByTestId('role-switch')).toHaveValue('Customer');
    await expect(page.getByTestId('logout')).toBeVisible();

    await expect(navbar.getByText('Home', { exact: true })).toHaveCount(0);
    const shopLink = page.getByTestId('shop-link');
    await expect(shopLink).toBeVisible();
    await expect(shopLink).toHaveText('Shop');
    await expect(shopLink).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('my-orders-link')).toBeVisible();
    await expect(page.getByTestId('my-orders-link')).not.toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('cart-button')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Shop', level: 1 })).toBeVisible();
    await expect(page.getByTestId('product-grid')).toBeVisible();
    await expect(page.locator('[data-testid^="product-card-"]')).toHaveCount(6);
    await expect(page.locator('.shop-placeholder-card')).toHaveCount(0);
  });

  test('dashboard placeholder uses the real personnel page palette and layout', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);

    const dashboard = page.locator('.dashboard-page');
    await expect(dashboard).toBeVisible();
    expect(await computedStyle(dashboard, 'background-color')).toBe('rgb(239, 242, 241)');
    expect(await computedStyle(dashboard, 'font-family')).toContain('Inter');

    const header = page.locator('.personnel-header');
    expect(await computedStyle(header, 'background-color')).toBe('rgb(0, 51, 102)');
    const welcome = page.getByRole('heading', {
      name: 'Welcome, Demo Customer!',
      level: 1,
    });
    await expect(welcome).toBeVisible();
    expect(await computedStyle(welcome, 'color')).toBe('rgb(255, 255, 255)');

    const sidebar = page.locator('.personnel-sidebar');
    expect(await computedStyle(sidebar, 'background-color')).toBe('rgb(2, 58, 74)');
    const activeItem = page.locator('.sidebar-item.active');
    await expect(activeItem).toHaveText('Dashboard');
    expect(await computedStyle(activeItem, 'background-color')).toBe('rgb(45, 141, 121)');
    expect(await computedStyle(activeItem, 'color')).toBe('rgb(255, 255, 255)');
    expect(await computedStyle(activeItem, 'font-weight')).toBe('700');

    await expect(page.getByTestId('signed-in-user')).toHaveText('Demo Customer');
    await expect(page.locator('.profile-info .role')).toContainText('Personnel');
    await expect(page.getByTestId('role-switch')).toBeVisible();
    await expect(page.getByTestId('role-switch')).toHaveValue('Personnel');
    await expect(page.getByTestId('logout')).toBeVisible();

    const card = page.locator('.personnel-placeholder-card');
    await expect(card).toBeVisible();
    expect(await computedStyle(card, 'background-color')).toBe('rgb(255, 255, 255)');
    expect(await computedStyle(card, 'border-radius')).toBe('10px');
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 2 })).toBeVisible();
    await expect(card).toContainText('Signed in as Demo Customer (Personnel)');
  });

  test('branding assets are bundled locally and served from the demo origin', async ({
    page,
  }) => {
    await page.goto('/#/');
    await expect(page.locator('.landing-page')).toBeVisible();

    const iconHref = await page.locator('link[rel="icon"]').getAttribute('href');
    expect(iconHref).toBe('/favicon.ico');

    const expectedAssets = [
      '/favicon.ico',
      '/assets/images/logo.png',
      '/assets/images/Product1.png',
      '/assets/images/Product2.png',
      '/assets/images/Product3.png',
      '/assets/images/detergent.WebP',
    ];

    for (const asset of expectedAssets) {
      const response = await page.request.get(asset);
      expect(response.status(), `${asset} status`).toBe(200);
      const body = await response.body();
      expect(body.length, `${asset} body size`).toBeGreaterThan(0);
    }

    const imageSources = await page
      .locator('img')
      .evaluateAll((elements) =>
        elements.map((element) => (element as HTMLImageElement).getAttribute('src')),
      );
    expect(imageSources.length).toBeGreaterThanOrEqual(4);
    for (const src of imageSources) {
      expect(src).toMatch(/^\/assets\/images\//);
    }
    const loaded = await page.locator('img').evaluateAll((elements) =>
      elements.every((element) => {
        const img = element as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      }),
    );
    expect(loaded).toBe(true);
  });
});
