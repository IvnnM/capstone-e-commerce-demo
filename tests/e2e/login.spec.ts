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
  storageSnapshot,
} from './helpers';

test.describe('US1 — sign in with a demo account and stay signed in', () => {
  test('login page starts clean with labeled controls and both demo accounts', async ({
    page,
  }) => {
    await gotoLogin(page);

    await expect(page).toHaveTitle('DKAT Store');
    await expect(page.getByRole('heading', { name: 'Login', level: 2 })).toBeVisible();

    const role = page.getByLabel('Role:');
    await expect(role).toBeVisible();
    await expect(role).toHaveValue('');
    await expect(role.locator('option')).toHaveText([
      'Select your role',
      'Customer',
      'Personnel',
    ]);
    const placeholderOption = role.locator('option').first();
    expect(
      await placeholderOption.evaluate((option) => (option as HTMLOptionElement).disabled),
    ).toBe(true);

    const email = page.getByLabel('Email Address:');
    const password = page.getByLabel('Password:');
    await expect(email).toHaveValue('');
    await expect(email).toHaveAttribute('type', 'email');
    await expect(password).toHaveValue('');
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
    await expect(demoBox).toContainText('personnel@demo.example');
    await expect(demoBox).toContainText('Demo Customer');
    await expect(demoBox).toContainText('Demo Personnel');
    await expect(demoBox).toContainText('Customer');
    await expect(demoBox).toContainText('Personnel');
    await expect(demoBox.locator('code').filter({ hasText: /^demo$/ })).toHaveCount(2);

    await expect(page.getByText('Forgot Password?')).toHaveCount(0);
    await expect(page.getByText('Register here')).toHaveCount(0);
    await expect(
      page.getByRole('link', { name: /Forgot Password|Register here/i }),
    ).toHaveCount(0);
  });

  test('login Back link returns to the public landing page', async ({ page }) => {
    await gotoLogin(page);
    await page.getByTestId('login-back').click();

    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('.landing-page')).toBeVisible();
    await expect(page.getByTestId('staff-login')).toBeVisible();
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

  test('personnel sign-in lands on /dashboard with a persistent session', async ({
    page,
  }) => {
    await signIn(page, PERSONNEL);

    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.locator('.dashboard-page')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Welcome, Demo Personnel!', level: 1 }),
    ).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Personnel');
    await expect(page.getByTestId('role-switch')).toHaveValue('Personnel');
    await expect(page.getByTestId('logout')).toBeVisible();

    const session = await readSession(page);
    expect(session).toMatchObject({
      email: 'personnel@demo.example',
      name: 'Demo Personnel',
      role: 'Personnel',
    });
    expect(session).not.toHaveProperty('expiresAt');

    await page.reload();
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(
      page.getByRole('heading', { name: 'Welcome, Demo Personnel!', level: 1 }),
    ).toBeVisible();
    await expect(page.getByTestId('role-switch')).toHaveValue('Personnel');
  });

  test('wrong password, unknown email, and role mismatch show one generic error with no session', async ({
    page,
  }) => {
    await gotoLogin(page);

    const attempts = [
      { role: 'Customer', email: 'customer@demo.example', password: 'wrong' },
      { role: 'Customer', email: 'nobody@demo.example', password: 'demo' },
      { role: 'Personnel', email: 'customer@demo.example', password: 'demo' },
      { role: 'Customer', email: 'personnel@demo.example', password: 'demo' },
    ] as const;

    for (const attempt of attempts) {
      await page.getByTestId('login-role').selectOption(attempt.role);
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
    await page.getByTestId('login-role').selectOption('Customer');
    await page.getByTestId('login-email').fill('  CUSTOMER@DEMO.EXAMPLE  ');
    await page.getByTestId('login-password').fill('demo');
    await page.getByTestId('login-submit').click();

    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Customer');
  });

  test('missing role is rejected with the generic error and no session', async ({
    page,
  }) => {
    await gotoLogin(page);
    await page.getByTestId('login-email').fill('customer@demo.example');
    await page.getByTestId('login-password').fill('demo');
    await page.getByTestId('login-submit').click();

    await expect(page.getByTestId('login-error')).toHaveText(GENERIC_LOGIN_ERROR);
    await expect(page).toHaveURL(/#\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();
  });

  test('blank fields and invalid email formats are blocked by validation', async ({
    page,
  }) => {
    // Completely blank form: role is the first invalid control.
    await gotoLogin(page);
    await page.getByTestId('login-submit').click();
    await expect(page.getByTestId('login-error')).toBeVisible();
    await expect(page.getByTestId('login-error')).toHaveText(GENERIC_LOGIN_ERROR);
    await expect(page).toHaveURL(/#\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();

    // Missing password: native validation blocks submission.
    await page.getByTestId('login-role').selectOption('Customer');
    await page.getByTestId('login-email').fill('customer@demo.example');
    await page.getByTestId('login-submit').click();
    const passwordValidity = await page
      .getByTestId('login-password')
      .evaluate((input: HTMLInputElement) => ({
        valid: input.checkValidity(),
        message: input.validationMessage,
      }));
    expect(passwordValidity.valid).toBe(false);
    expect(passwordValidity.message.length).toBeGreaterThan(0);
    await expect(page).toHaveURL(/#\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();

    // Invalid email format: native validation blocks submission.
    await page.getByTestId('login-email').fill('not-an-email');
    await page.getByTestId('login-password').fill('demo');
    await page.getByTestId('login-submit').click();
    const emailValidity = await page
      .getByTestId('login-email')
      .evaluate((input: HTMLInputElement) => ({
        valid: input.checkValidity(),
        message: input.validationMessage,
      }));
    expect(emailValidity.valid).toBe(false);
    expect(emailValidity.message.length).toBeGreaterThan(0);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();
  });

  test('double-submitting valid credentials still navigates once to the role home', async ({
    page,
  }) => {
    await gotoLogin(page);
    await fillLoginForm(page, CUSTOMER, { role: 'Customer' });
    await page.getByTestId('login-submit').dblclick();

    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('logout')).toBeVisible();
  });
});

test.describe('US2 — role-based screens and route guards', () => {
  test('guest landing matches the DKAT landing entry points', async ({ page }) => {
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

    const staffLogin = page.getByTestId('staff-login');
    const cta = page.getByTestId('landing-cta');
    await expect(staffLogin).toBeVisible();
    await expect(staffLogin).toContainText('Staff Login');
    await expect(staffLogin).toHaveAttribute('href', '#/login');
    await expect(cta).toBeVisible();
    await expect(cta).toContainText('View Website');
    await expect(cta).toHaveAttribute('href', '#/login');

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

    await staffLogin.click();
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/#\/$/);
    await page.getByTestId('landing-cta').click();
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
  });

  test('guests requesting protected screens are redirected to /login', async ({ page }) => {
    await page.goto('/#/shop');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    await expect(page.locator('.shop-page')).toHaveCount(0);
    await expect(page.getByTestId('logout')).toHaveCount(0);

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
    await signIn(page, PERSONNEL);
    await expect(page).toHaveURL(/#\/dashboard$/);

    for (const path of ['/#/login', '/#/', '/#/shop']) {
      await page.goto(path);
      await expect(page).toHaveURL(/#\/dashboard$/);
      await expect(page.locator('.dashboard-page')).toBeVisible();
      await expect(page.getByTestId('signed-in-user')).toContainText('Demo Personnel');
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

  test('Personnel switches to Customer and keeps account identity', async ({ page }) => {
    await signIn(page, PERSONNEL);
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByTestId('role-switch')).toHaveValue('Personnel');

    await page.getByTestId('role-switch').selectOption('Customer');

    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.locator('.shop-page')).toBeVisible();
    await expect(page.getByTestId('role-switch')).toHaveValue('Customer');
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Personnel');
    await expect(page.locator('.identity-role')).toHaveText('Customer');
    expect(await readSession(page)).toMatchObject({
      email: 'personnel@demo.example',
      name: 'Demo Personnel',
      role: 'Customer',
    });

    await page.reload();
    await expect(page).toHaveURL(/#\/shop$/);
    await expect(page.getByTestId('role-switch')).toHaveValue('Customer');
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Personnel');
  });

  test('role switch is absent for guests on landing and login', async ({ page }) => {
    await page.goto('/#/');
    await expect(page.locator('.landing-page')).toBeVisible();
    await expect(page.getByTestId('role-switch')).toHaveCount(0);
    await expect(page.getByLabel('Active role')).toHaveCount(0);

    await page.goto('/#/login');
    await expect(page.getByTestId('login-submit')).toBeVisible();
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

  test('Logout and reset from /shop wipes cec:v1: keys, keeps other keys, and blocks protected routes', async ({
    page,
  }) => {
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/#\/shop$/);
    await seedDemoStorage(page);

    await page.getByTestId('logout').click();
    const dialog = page.getByRole('dialog', { name: 'Logout and reset data?' });
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('confirm-logout').click();

    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    await expect(page.locator('.shop-page')).toHaveCount(0);
    await expect(page.getByTestId('signed-in-user')).toHaveCount(0);

    const after = await storageSnapshot(page);
    expect(Object.keys(after).filter((key) => key.startsWith('cec:v1:'))).toEqual([]);
    expect(after['other-app-key']).toBe('keep-me');
    expect(after['pgd:v1:projects']).toBe('[]');

    // Direct addresses to protected screens redirect back to /login.
    await page.goto('/#/shop');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    await page.goto('/#/dashboard');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();

    // Browser Back never reveals a protected screen after logout.
    await page.goBack();
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    await expect(page.locator('.shop-page')).toHaveCount(0);
    await expect(page.locator('.dashboard-page')).toHaveCount(0);

    // Signing in again works and previous edits/drafts stay gone.
    await fillLoginForm(page, PERSONNEL, { role: 'Personnel' });
    await page.getByTestId('login-submit').click();
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.locator('.dashboard-page')).toBeVisible();
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Personnel');
    await expect(page.locator('.profile-info .role')).toContainText('Personnel');

    const storage = await storageSnapshot(page);
    expect(storage).not.toHaveProperty('cec:v1:demo-record');
    expect(storage).not.toHaveProperty('cec:v1:draft:product-form');
    expect(Object.keys(storage).filter((key) => key.startsWith('cec:v1:'))).toEqual([
      'cec:v1:session',
    ]);
    expect(storage['other-app-key']).toBe('keep-me');
    expect(storage['pgd:v1:projects']).toBe('[]');
  });

  test('Logout and reset also works from the Personnel dashboard', async ({ page }) => {
    await signIn(page, PERSONNEL);
    await expect(page).toHaveURL(/#\/dashboard$/);
    await seedDemoStorage(page);

    await page.getByTestId('logout').click();
    const dialog = page.getByRole('dialog', { name: 'Logout and reset data?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep data' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByTestId('signed-in-user')).toContainText('Demo Personnel');

    await page.getByTestId('logout').click();
    const confirmDialog = page.getByRole('dialog', { name: 'Logout and reset data?' });
    await confirmDialog.getByTestId('confirm-logout').click();

    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    const after = await storageSnapshot(page);
    expect(Object.keys(after).filter((key) => key.startsWith('cec:v1:'))).toEqual([]);
    expect(after['other-app-key']).toBe('keep-me');
    expect(after['pgd:v1:projects']).toBe('[]');

    await page.goto('/#/dashboard');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
  });

  test('corrupt stored session falls back to signed out and protected routes redirect', async ({
    page,
  }) => {
    // Seed a corrupt session before the app boots on a protected address.
    await page.addInitScript(() => {
      localStorage.setItem('cec:v1:session', '{broken');
    });
    await page.goto('/#/shop');

    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('cec:v1:session'))).toBeNull();
  });
});
