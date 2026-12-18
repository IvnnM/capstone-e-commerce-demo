import { expect, test, type Page } from '@playwright/test';
import { CUSTOMER, signIn } from './helpers';

async function headerMetrics(page: Page, contentSelector: string) {
  return page.evaluate((selector) => {
    const nav = document.querySelector('.customer-navbar');
    const content = document.querySelector(selector);
    if (!nav || !content) return null;
    const navRect = nav.getBoundingClientRect();
    const contentRect = content.getBoundingClientRect();
    return {
      navHeight: navRect.height,
      navBottom: navRect.bottom,
      contentTop: contentRect.top,
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    };
  }, contentSelector);
}

test.describe('Customer header refresh', () => {
  test('signed-in desktop header groups Shop + My Orders left, account controls right, and hides the visible role label', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);

    const navbar = page.locator('.customer-navbar');
    await expect(navbar).toBeVisible();
    await expect(page.getByTestId('shop-link')).toHaveText('Shop');
    await expect(page.getByTestId('shop-link')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('my-orders-link')).toHaveText('My Orders');
    await expect(page.getByTestId('my-orders-link')).not.toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('cart-button')).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toContainText(
      'Demo Customer',
    );
    await expect(page.getByTestId('role-switch')).toBeVisible();
    await expect(page.getByTestId('logout')).toBeVisible();

    // Visible label is dropped on desktop; the select keeps its accessible name.
    await expect(page.locator('.customer-role-switch .role-switch-label')).toBeHidden();
    await expect(page.getByLabel('Active role')).toHaveCount(1);

    const metrics = await headerMetrics(page, '.shop-catalog-header');
    expect(metrics).not.toBeNull();
    if (!metrics) return;
    expect(metrics.navHeight).toBeLessThan(100);
    expect(metrics.contentTop).toBeGreaterThan(metrics.navBottom);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.viewportWidth);
  });

  test('Customer can return to Shop from Orders via the nav link, while My Cart opens the shop drawer', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await page.getByTestId('view-product-dry-acid-5kg').click();
    await page.getByTestId('add-to-cart').click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');

    await page.getByTestId('my-orders-link').click();
    await expect(page).toHaveURL(/#\/orders$/);
    await expect(page.getByTestId('my-orders-link')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('shop-link')).toBeVisible();
    await expect(page.getByTestId('cart-count')).toHaveText('1');

    await page.getByTestId('shop-link').click();
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('shop-link')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(
      page.getByRole('heading', { name: 'Your Shopping Cart', level: 2 }),
    ).toHaveCount(0);

    await page.getByTestId('my-orders-link').click();
    await expect(page).toHaveURL(/#\/orders$/);
    await page.getByTestId('cart-button').click();
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(
      page.getByRole('heading', { name: 'Your Shopping Cart', level: 2 }),
    ).toBeVisible();
    await expect(page.getByTestId('cart-line-dry-acid-5kg')).toBeVisible();

    // The auto-open route state is cleared so refreshing does not reopen the drawer.
    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'Your Shopping Cart', level: 2 }),
    ).toHaveCount(0);
    await expect(page.getByTestId('cart-count')).toHaveText('1');
  });

  test('below 1200px the signed-in header collapses into a compact menu without overlapping content', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await page.setViewportSize({ width: 1024, height: 768 });

    await expect(page.getByTestId('customer-menu-button')).toBeVisible();
    await expect(page.getByTestId('shop-link')).toHaveCount(0);
    await expect(page.getByTestId('my-orders-link')).toHaveCount(0);
    await expect(page.getByTestId('cart-button')).toBeVisible();
    const tabletMetrics = await headerMetrics(page, '.shop-catalog-header');
    expect(tabletMetrics).not.toBeNull();
    if (tabletMetrics) {
      expect(tabletMetrics.navHeight).toBeLessThan(100);
      expect(tabletMetrics.contentTop).toBeGreaterThan(tabletMetrics.navBottom);
      expect(tabletMetrics.scrollWidth).toBeLessThanOrEqual(
        tabletMetrics.viewportWidth,
      );
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const menuButton = page.getByTestId('customer-menu-button');
    await expect(menuButton).toBeVisible();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('customer-mobile-menu')).toHaveCount(0);

    const mobileMetrics = await headerMetrics(page, '.shop-catalog-header');
    expect(mobileMetrics).not.toBeNull();
    if (mobileMetrics) {
      expect(mobileMetrics.navHeight).toBeLessThan(90);
      expect(mobileMetrics.contentTop).toBeGreaterThan(mobileMetrics.navBottom);
      expect(mobileMetrics.scrollWidth).toBeLessThanOrEqual(
        mobileMetrics.viewportWidth,
      );
    }

    await menuButton.click();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    const menu = page.getByTestId('customer-mobile-menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByTestId('shop-link')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(menu.getByTestId('my-orders-link')).toBeVisible();
    await expect(menu.getByTestId('signed-in-user')).toContainText(
      'Demo Customer',
    );
    await expect(menu.getByTestId('role-switch')).toHaveValue('Customer');
    await expect(menu.getByTestId('logout')).toBeVisible();

    // Escape closes the menu and returns focus to its trigger.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('customer-mobile-menu')).toHaveCount(0);
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await expect(menuButton).toBeFocused();

    // Outside click also closes the menu.
    await menuButton.click();
    await expect(page.getByTestId('customer-mobile-menu')).toBeVisible();
    await page.mouse.click(4, 500);
    await expect(page.getByTestId('customer-mobile-menu')).toHaveCount(0);

    // My Orders then Shop from the menu both navigate and close the menu.
    await menuButton.click();
    await page
      .getByTestId('customer-mobile-menu')
      .getByTestId('my-orders-link')
      .click();
    await expect(page).toHaveURL(/#\/orders$/);
    await expect(page.getByTestId('customer-mobile-menu')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: 'My Orders', level: 1 }),
    ).toBeVisible();
    const ordersMetrics = await headerMetrics(page, '.orders-header');
    expect(ordersMetrics).not.toBeNull();
    if (ordersMetrics) {
      expect(ordersMetrics.contentTop).toBeGreaterThan(ordersMetrics.navBottom);
    }

    // Tapping the link for the page already open still closes the menu.
    await menuButton.click();
    await page
      .getByTestId('customer-mobile-menu')
      .getByTestId('my-orders-link')
      .click();
    await expect(page).toHaveURL(/#\/orders$/);
    await expect(page.getByTestId('customer-mobile-menu')).toHaveCount(0);

    await menuButton.click();
    await page
      .getByTestId('customer-mobile-menu')
      .getByTestId('shop-link')
      .click();
    await expect(page).toHaveURL(/#\/shop$/);

    await menuButton.click();
    await page
      .getByTestId('customer-mobile-menu')
      .getByTestId('logout')
      .click();
    await expect(page.getByRole('dialog', { name: 'Logout and reset data?' })).toBeVisible();
  });

  test('guest mobile header keeps compact brand, My Cart, and Login with no Shop/Home links', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/#/shop');
    await expect(page.locator('.shop-page')).toBeVisible();

    const navbar = page.locator('.customer-navbar');
    await expect(navbar.locator('.navbar-brand')).toBeVisible();
    await expect(page.getByTestId('cart-button')).toBeVisible();
    await expect(page.getByTestId('shop-login')).toBeVisible();
    await expect(page.getByTestId('customer-menu-button')).toHaveCount(0);
    await expect(page.getByTestId('shop-link')).toHaveCount(0);
    await expect(page.getByTestId('my-orders-link')).toHaveCount(0);
    await expect(navbar.getByText('Home', { exact: true })).toHaveCount(0);
    await expect(navbar.getByText('Shop', { exact: true })).toHaveCount(0);

    const metrics = await headerMetrics(page, '.shop-catalog-header');
    expect(metrics).not.toBeNull();
    if (!metrics) return;
    expect(metrics.navHeight).toBeLessThan(90);
    expect(metrics.contentTop).toBeGreaterThan(metrics.navBottom);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.viewportWidth);
  });
});
