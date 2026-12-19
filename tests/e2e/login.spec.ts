import { expect, test } from '@playwright/test';
import {
  CUSTOMER,
  fillLoginForm,
  GENERIC_LOGIN_ERROR,
  gotoLogin,
  PERSONNEL,
  readSession,
  seedDemoStorage,
  signIn,
  signInAsPersonnel,
  storageSnapshot,
} from './helpers';

test.describe('US1 — sign in with the demo account and stay signed in', () => {
  test('login page starts prefilled with labeled controls, no role picker, and one demo account', async ({
    page,
  }) => {
    await gotoLogin(page);

    await expect(page).toHaveTitle('DKAT Store');
    await expect(page.getByRole('heading', { name: 'Login', level: 2 })).toBeVisible();

    await expect(page.getByTestId('login-role')).toHaveCount(0);
    await expect(page.getByLabel('Role:')).toHaveCount(0);

    const email = page.getByLabel('Email Address:');
    const password = page.getByLabel('Password:');
    await expect(email).toHaveValue('customer@demo.example');
    await expect(email).toHaveAttribute('type', 'email');
    await expect(password).toHaveValue('demo');
    await expect(password).toHaveAttribute('type', 'password');

    const back = page.getByTestId('login-back');
    await expect(back).toBeVisible();
    await expect(back).toContainText('Back');
    await expect(back.locator('.bi-arrow-left')).toBeVisible();

    const toggle = page.getByTestId('login-toggle-password');
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAccessibleName('Show password');
    await toggle.click();
    await expect(toggle).toHaveAccessibleName('Hide password');
    await expect(password).toHaveAttribute('type', 'text');
    await expect(toggle.locator('.bi-eye-slash')).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAccessibleName('Show password');
    await expect(password).toHaveAttribute('type', 'password');

    const demoBox = page.getByTestId('demo-accounts');
    await expect(demoBox).toBeVisible();
    await expect(demoBox).toContainText('customer@demo.example');
    await expect(demoBox).toContainText('Demo Customer');
    await expect(demoBox).toContainText('Customer');
    await expect(demoBox).not.toContainText('personnel@demo.example');
    await expect(demoBox).not.toContainText('Demo Personnel');
    await expect(demoBox.locator('code').filter({ hasText: /^demo$/ })).toHaveCount(1);

    await expect(page.getByText('Forgot Password?')).toHaveCount(0);
    await expect(page.getByText('Register here')).toHaveCount(0);
    await expect(
      page.getByRole('link', { name: /Forgot Password|Register here/i }),
    ).toHaveCount(0);
  });

  test('login Back link returns to the public landing page without Staff Login', async ({
    page,
  }) => {
    await gotoLogin(page);
    await page.getByTestId('login-back').click();

    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('.landing-page')).toBeVisible();
    await expect(page.getByTestId('staff-login')).toHaveCount(0);
    await expect(page.getByTestId('landing-cta')).toHaveAttribute('href', '#/shop');
  });

  test('customer sign-in lands on /shop with a persistent session', async ({ page }) => {
    await signIn(page, CUSTOMER);

    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();

    const identity = page.getByTestId('signed-in-user');
    await expect(identity).toContainText('Demo Customer');
    await expect(identity).toContainText('Customer');
    await expect(page.getByTestId('role-switch')).toHaveValue('Customer');
    await expect(page.getByTestId('logout')).toBeVisible();
    await expect(page.getByTestId('login-submit')).toHaveCount(0);

    const session = await readSession(page);
    expect(session).toMatchObject({
      email: 'customer@demo.example',
      name: 'Demo Customer',
      role: 'Customer',
    });
    expect(typeof session?.loggedInAt).toBe('string');
    expect(Number.isNaN(Date.parse(String(session?.loggedInAt)))).toBe(false);
    expect(session).not.toHaveProperty('expiresAt');

    await page.reload();
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
    await expect(page.getByTestId('role-switch')).toHaveValue('Customer');
  });

  test('wrong password, unknown email, and personnel credentials show one generic error with no session', async ({
    page,
  }) => {
    await gotoLogin(page);

    const attempts = [
      { email: 'customer@demo.example', password: 'wrong' },
      { email: 'nobody@demo.example', password: 'demo' },
      { email: PERSONNEL.email, password: PERSONNEL.password },
    ] as const;

    for (const attempt of attempts) {
      await page.getByTestId('login-email').fill(attempt.email);
      await page.getByTestId('login-password').fill(attempt.password);
      await page.getByTestId('login-submit').click();

      const error = page.getByTestId('login-error');
      await expect(error).toBeVisible();
      await expect(error).toHaveText(GENERIC_LOGIN_ERROR);
      await expect(error).toHaveAttribute('role', 'alert');
      await expect(page).toHaveURL(/#\/login$/);
      await expect(page.getByTestId('login-submit')).toBeVisible();
      await expect(page.getByTestId('signed-in-user')).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();
    }
  });

  test('email match ignores surrounding spaces and letter case', async ({ page }) => {
    await gotoLogin(page);
    await page.getByTestId('login-email').fill('  CUSTOMER@DEMO.EXAMPLE  ');
    await expect(page.getByTestId('login-password')).toHaveValue('demo');
    await page.getByTestId('login-submit').click();

    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
  });

  test('blank fields and invalid email formats are blocked by validation', async ({
    page,
  }) => {
    await gotoLogin(page);
    const email = page.getByTestId('login-email');
    const password = page.getByTestId('login-password');
    const submit = page.getByTestId('login-submit');

    // Completely blank form: native validation blocks submission.
    await email.fill('');
    await password.fill('');
    await submit.click();
    expect(
      await email.evaluate((input: HTMLInputElement) => input.checkValidity()),
    ).toBe(false);
    expect(
      await password.evaluate((input: HTMLInputElement) => input.checkValidity()),
    ).toBe(false);
    await expect(page).toHaveURL(/#\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();

    // Missing password: native validation blocks submission.
    await email.fill('customer@demo.example');
    await submit.click();
    const passwordValidity = await password.evaluate((input: HTMLInputElement) => ({
      valid: input.checkValidity(),
      message: input.validationMessage,
    }));
    expect(passwordValidity.valid).toBe(false);
    expect(passwordValidity.message.length).toBeGreaterThan(0);
    await expect(page).toHaveURL(/#\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();

    // Invalid email format: native validation blocks submission.
    await email.fill('not-an-email');
    await password.fill('demo');
    await submit.click();
    const emailValidity = await email.evaluate((input: HTMLInputElement) => ({
      valid: input.checkValidity(),
      message: input.validationMessage,
    }));
    expect(emailValidity.valid).toBe(false);
    expect(emailValidity.message.length).toBeGreaterThan(0);
    await expect(submit).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();
  });

  test('double-submitting valid credentials still navigates once to the shop', async ({
    page,
  }) => {
    await gotoLogin(page);
    await fillLoginForm(page, CUSTOMER);
    await page.getByTestId('login-submit').dblclick();

    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('logout')).toBeVisible();
  });
});

test.describe('US2 — public guest storefront and route guards', () => {
  test('guest landing matches the DKAT landing entry points and opens guest shop', async ({
    page,
  }) => {
    await page.goto('/#/');
    await expect(page).toHaveURL(/#\/$/);

    const landing = page.locator('.landing-page');
    await expect(landing).toBeVisible();
    await expect(landing.locator('.navbar-brand')).toHaveText('DKAT Store.');
    await expect(
      page.getByRole('heading', {
        name: 'DKAT Chlorine and Swimming Pool Supply Trading',
        level: 1,
      }),
    ).toBeVisible();
    await expect(
      page.getByText(/We're here to help with your swimming pool/i),
    ).toBeVisible();

    await expect(page.getByTestId('staff-login')).toHaveCount(0);
    const cta = page.getByTestId('landing-cta');
    await expect(cta).toBeVisible();
    await expect(cta).toContainText('View Website');
    await expect(cta).toHaveAttribute('href', '#/shop');

    const images = page.locator('[data-testid="landing-product-grid"] img');
    await expect(images).toHaveCount(4);
    const imageData = await images.evaluateAll((elements) =>
      elements.map((element) => {
        const img = element as HTMLImageElement;
        return { src: img.getAttribute('src'), loaded: img.complete && img.naturalWidth > 0 };
      }),
    );
    for (const image of imageData) {
      expect(image.src).toMatch(/^\/assets\/images\/Product[123]\.png$/);
      expect(image.loaded).toBe(true);
    }

    await cta.click();
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('shop-login')).toBeVisible();
    await expect(page.getByTestId('login-submit')).toHaveCount(0);
    await expect(page.getByTestId('signed-in-user')).toHaveCount(0);
    await expect(page.getByTestId('role-switch')).toHaveCount(0);
    await expect(page.getByTestId('logout')).toHaveCount(0);
    await expect(page.getByTestId('product-grid')).toBeVisible();
    await expect(page.locator('.shop-account-line')).toHaveCount(0);
    await expect(page.locator('.shop-email')).toHaveCount(0);
    expect(await readSession(page)).toBeNull();

    await page.getByTestId('shop-login').click();
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    await expect(page.getByTestId('login-email')).toHaveValue('customer@demo.example');
  });

  test('guest shop is public while /dashboard still redirects to /login', async ({
    page,
  }) => {
    await page.goto('/#/shop');
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('shop-login')).toBeVisible();
    await expect(page.getByTestId('login-submit')).toHaveCount(0);
    await expect(page.getByTestId('signed-in-user')).toHaveCount(0);
    await expect(page.getByTestId('role-switch')).toHaveCount(0);
    await expect(page.getByTestId('logout')).toHaveCount(0);
    expect(await readSession(page)).toBeNull();

    await page.goto('/#/dashboard');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    await expect(page.locator('.dashboard-page')).toHaveCount(0);
    await expect(page.getByTestId('logout')).toHaveCount(0);
  });

  test('signed-in Customer is kept on /shop for /login, /, and /dashboard', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);

    for (const path of ['/#/login', '/#/', '/#/dashboard']) {
      await page.goto(path);
      await expect(page).toHaveURL(/#\/shop$/);
      await expect(page.locator('.shop-page')).toBeVisible();
      await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
      await expect(page.getByTestId('login-submit')).toHaveCount(0);
    }
  });

  test('signed-in Personnel is kept on /dashboard for /login, /, and /shop', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await expect(page).toHaveURL(/#\/dashboard$/);

    for (const path of ['/#/login', '/#/', '/#/shop']) {
      await page.goto(path);
      await expect(page).toHaveURL(/#\/dashboard$/);
      await expect(page.locator('.dashboard-page')).toBeVisible();
      await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
      await expect(page.locator('.profile-info .role')).toContainText('Personnel');
      await expect(page.getByTestId('login-submit')).toHaveCount(0);
    }
  });

  test('unknown address shows not-found with a way back for guests', async ({ page }) => {
    await page.goto('/#/does-not-exist');

    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    const back = page.getByTestId('not-found-home');
    await expect(back).toHaveText('Back to home');
    await expect(back).toHaveAttribute('href', '#/');
    await back.click();

    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('.landing-page')).toBeVisible();
  });

  test('unknown address offers role-home links to signed-in users', async ({ page }) => {
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);
    await page.goto('/#/does-not-exist');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    let back = page.getByTestId('not-found-home');
    await expect(back).toHaveText('Back to Shop');
    await expect(back).toHaveAttribute('href', '#/shop');
    await back.click();
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();

    // Confirm the Personnel role gets its own home link too.
    await page.getByTestId('role-switch').selectOption('Personnel');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await page.goto('/#/missing-page');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    back = page.getByTestId('not-found-home');
    await expect(back).toHaveText('Back to Dashboard');
    await expect(back).toHaveAttribute('href', '#/dashboard');
    await back.click();
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.locator('.dashboard-page')).toBeVisible();
  });
});

test.describe('US3 — switch role without logging in again', () => {
  test('Customer switches to Personnel, persists across reload, and switches back', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);
    const roleSwitch = page.getByTestId('role-switch');
    await expect(roleSwitch).toHaveValue('Customer');

    await roleSwitch.selectOption('Personnel');

    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.locator('.dashboard-page')).toBeVisible();
    await expect(page.locator('.shop-page')).toHaveCount(0);
    // Identity stays the signed-in account; only the active role changes.
    await expect(
      page.getByRole('heading', { name: 'Welcome, Demo Customer!', level: 1 }),
    ).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
    await expect(page.getByTestId('role-switch')).toHaveValue('Personnel');
    await expect(page.locator('.identity-role')).toHaveCount(0);
    await expect(page.locator('.profile-info .role')).toContainText('Personnel');
    await expect(page.getByTestId('login-submit')).toHaveCount(0);

    const switched = await readSession(page);
    expect(switched).toMatchObject({
      email: 'customer@demo.example',
      name: 'Demo Customer',
      role: 'Personnel',
    });

    await page.reload();
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByTestId('role-switch')).toHaveValue('Personnel');
    await expect(
      page.getByRole('heading', { name: 'Welcome, Demo Customer!', level: 1 }),
    ).toBeVisible();

    await page.getByTestId('role-switch').selectOption('Customer');
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('role-switch')).toHaveValue('Customer');
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
    await expect(page.locator('.identity-role')).toHaveText('Customer');
    expect(await readSession(page)).toMatchObject({ role: 'Customer' });
  });

  test('Personnel session switches back to Customer and keeps customer identity', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByTestId('role-switch')).toHaveValue('Personnel');
    await expect(
      page.getByRole('heading', { name: 'Welcome, Demo Customer!', level: 1 }),
    ).toBeVisible();
    expect(await readSession(page)).toMatchObject({
      email: 'customer@demo.example',
      name: 'Demo Customer',
      role: 'Personnel',
    });

    await page.getByTestId('role-switch').selectOption('Customer');

    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('role-switch')).toHaveValue('Customer');
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
    await expect(page.locator('.identity-role')).toHaveText('Customer');
    expect(await readSession(page)).toMatchObject({
      email: 'customer@demo.example',
      name: 'Demo Customer',
      role: 'Customer',
    });

    await page.reload();
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('role-switch')).toHaveValue('Customer');
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
  });

  test('role switch is absent for guests on landing, login, and guest shop', async ({
    page,
  }) => {
    await page.goto('/#/');
    await expect(page.locator('.landing-page')).toBeVisible();
    await expect(page.getByTestId('role-switch')).toHaveCount(0);
    await expect(page.getByLabel('Active role')).toHaveCount(0);

    await page.goto('/#/login');
    await expect(page.getByTestId('login-submit')).toBeVisible();
    await expect(page.getByTestId('role-switch')).toHaveCount(0);
    await expect(page.getByLabel('Active role')).toHaveCount(0);

    await page.goto('/#/shop');
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('shop-login')).toBeVisible();
    await expect(page.getByTestId('role-switch')).toHaveCount(0);
    await expect(page.getByLabel('Active role')).toHaveCount(0);
  });
});

test.describe('US4 — log out and reset demo data', () => {
  test('Keep data, Escape, close button, and backdrop dismiss without changing session or data', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);
    await seedDemoStorage(page);
    const before = await storageSnapshot(page);

    const openDialog = async () => {
      await page.getByTestId('logout').click();
      const dialog = page.getByRole('dialog', { name: 'Logout and reset data?' });
      await expect(dialog).toBeVisible();
      return dialog;
    };

    // Keep data button
    let dialog = await openDialog();
    await expect(dialog).toContainText(
      'Logging out will permanently delete the changes you made in this browser:',
    );
    await expect(dialog).toContainText('Saved demo records and changes');
    await expect(dialog).toContainText('Unsaved form drafts');
    await expect(dialog).toContainText(
      'The initial demo data will be restored. Your added or edited records cannot be recovered.',
    );
    const keep = dialog.getByRole('button', { name: 'Keep data' });
    const confirm = dialog.getByRole('button', { name: 'Logout and reset' });
    await expect(keep).toBeVisible();
    await expect(confirm).toBeVisible();
    await expect(confirm).toHaveClass(/btn-danger/);
    await expect(confirm).toHaveAttribute('data-testid', 'confirm-logout');
    await expect(keep).toHaveAttribute('data-testid', 'cancel-logout');
    await keep.click();

    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
    expect(await storageSnapshot(page)).toEqual(before);

    // Escape key
    dialog = await openDialog();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
    expect(await storageSnapshot(page)).toEqual(before);

    // Close (x) button
    dialog = await openDialog();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/#\/shop$/);
    expect(await storageSnapshot(page)).toEqual(before);

    // Backdrop click
    dialog = await openDialog();
    await page.locator('.app-modal-backdrop').click({ position: { x: 5, y: 5 } });
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
    expect(await storageSnapshot(page)).toEqual(before);
  });

  test('Logout and reset from /shop wipes changes, restores seed products, keeps other keys, and returns to guest shop', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);
    await seedDemoStorage(page);

    await page.getByTestId('logout').click();
    const dialog = page.getByRole('dialog', { name: 'Logout and reset data?' });
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('confirm-logout').click();

    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('shop-login')).toBeVisible();
    await expect(page.getByTestId('login-submit')).toHaveCount(0);
    await expect(page.getByTestId('signed-in-user')).toHaveCount(0);
    await expect(page.getByTestId('role-switch')).toHaveCount(0);
    await expect(page.getByTestId('logout')).toHaveCount(0);
    expect(await readSession(page)).toBeNull();

    const after = await storageSnapshot(page);
    expect(
      Object.keys(after)
        .filter((key) => key.startsWith('cec:v1:'))
        .sort(),
    ).toEqual(['cec:v1:orders', 'cec:v1:products']);
    expect(JSON.parse(after['cec:v1:products'] ?? '[]')).toHaveLength(12);
    expect(JSON.parse(after['cec:v1:orders'] ?? '[]')).toHaveLength(12);
    expect(after['other-app-key']).toBe('keep-me');
    expect(after['pgd:v1:projects']).toBe('[]');

    // Guest shop stays public without a session; /dashboard still redirects to /login.
    await page.goto('/#/shop');
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('shop-login')).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toHaveCount(0);
    await page.goto('/#/dashboard');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();

    // Browser Back never reveals a signed-in screen after logout.
    await page.goBack();
    await expect(page.locator('.dashboard-page')).toHaveCount(0);
    await expect(page.getByTestId('signed-in-user')).toHaveCount(0);

    // Signing in again works and previous edits/drafts stay gone.
    await gotoLogin(page);
    await fillLoginForm(page, CUSTOMER);
    await page.getByTestId('login-submit').click();
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
    await expect(page.getByTestId('role-switch')).toHaveValue('Customer');

    const storage = await storageSnapshot(page);
    expect(storage).not.toHaveProperty('cec:v1:demo-record');
    expect(storage).not.toHaveProperty('cec:v1:draft:product-form');
    expect(
      Object.keys(storage)
        .filter((key) => key.startsWith('cec:v1:'))
        .sort(),
    ).toEqual(['cec:v1:orders', 'cec:v1:products', 'cec:v1:session']);
    expect(storage['other-app-key']).toBe('keep-me');
    expect(storage['pgd:v1:projects']).toBe('[]');
  });

  test('Logout and reset also works from the Personnel dashboard and fresh login resets to Customer', async ({
    page,
  }) => {
    await signInAsPersonnel(page);
    await expect(page).toHaveURL(/#\/dashboard$/);
    await seedDemoStorage(page);

    await page.getByTestId('logout').click();
    const dialog = page.getByRole('dialog', { name: 'Logout and reset data?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep data' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
    await expect(page.locator('.profile-info .role')).toContainText('Personnel');

    await page.getByTestId('logout').click();
    const confirmDialog = page.getByRole('dialog', { name: 'Logout and reset data?' });
    await confirmDialog.getByTestId('confirm-logout').click();

    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('shop-login')).toBeVisible();
    await expect(page.getByTestId('login-submit')).toHaveCount(0);
    await expect(page.getByTestId('signed-in-user')).toHaveCount(0);
    const after = await storageSnapshot(page);
    expect(
      Object.keys(after)
        .filter((key) => key.startsWith('cec:v1:'))
        .sort(),
    ).toEqual(['cec:v1:orders', 'cec:v1:products']);
    expect(JSON.parse(after['cec:v1:products'] ?? '[]')).toHaveLength(12);
    expect(JSON.parse(after['cec:v1:orders'] ?? '[]')).toHaveLength(12);
    expect(after['other-app-key']).toBe('keep-me');
    expect(after['pgd:v1:projects']).toBe('[]');

    await page.goto('/#/dashboard');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();

    // Fresh login after switching to Personnel starts as Customer again.
    await page.getByTestId('login-submit').click();
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('role-switch')).toHaveValue('Customer');
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
  });

  test('corrupt stored session falls back to guest shop and /dashboard redirects to /login', async ({
    page,
  }) => {
    // Seed a corrupt session before the app boots on the public storefront.
    await page.addInitScript(() => {
      localStorage.setItem('cec:v1:session', '{broken');
    });
    await page.goto('/#/shop');

    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('shop-login')).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();

    await page.goto('/#/dashboard');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();
  });
});
