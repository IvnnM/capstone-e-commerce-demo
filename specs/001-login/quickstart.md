# Quickstart Validation Guide: Demo Login & Role Access

**Feature**: `001-login` | **Date**: 2026-12-18

## Prerequisites

- Node.js 20+ and npm
- Windows with Microsoft Edge installed (Playwright config uses the `msedge` channel, same as
  `mmc-project-tracking-demo`)
- Reference project available (read-only, not required at runtime):
  `..\CAPSTONE` for design comparison; `..\mmc-project-tracking-demo` for behavior comparison

## Setup

```powershell
cd "C:\Users\Ivan Medrano\OneDrive\Documents\Projects\capstone-e-commerce-demo"
npm install
```

## Run the app

```powershell
npm run dev
# open http://127.0.0.1:5173
```

## Automated verification

```powershell
npm test        # Vitest unit tests (auth, storage, roles)
npm run test:e2e  # Playwright e2e (starts Vite dev server automatically)
npm run build   # production build must succeed
```

All three MUST pass (constitution gate).

## Manual validation scenarios

### US1 — Sign in and stay signed in

1. Open `/#/login`. Expect: white card on grey, `Role:` select showing "Select your role",
   empty Email/Password, eye toggle, blue `Login` button, `Back` link, demo accounts box listing
   `customer@demo.example` / `demo` (Customer) and `personnel@demo.example` / `demo` (Personnel).
   No "Forgot Password?" or "Register here" links.
2. Submit with empty fields → browser validation blocks; choose role + enter
   `customer@demo.example` / `demo` → lands on `/#/shop`; header shows `Demo Customer`, role
   switch = Customer, Logout.
3. Reload → still on `/#/shop` signed in.
4. Logout → `Logout and reset data?` dialog → `Logout and reset` → lands on `/#/login`.
5. Sign in with `personnel@demo.example` / `demo` and Personnel role → lands on `/#/dashboard`.
6. Try wrong password, unknown email, and customer credentials with Personnel selected → each
   shows the single generic error and stays on `/#/login`.
7. Try `  CUSTOMER@DEMO.EXAMPLE  ` / `demo` with Customer → succeeds.

### US2 — Landing and guards

1. Signed out, open `/#/` → DKAT landing (navbar `DKAT Store.` + `Staff Login`, hero, product
   image grid). Both buttons lead to `/#/login`.
2. Signed out, open `/#/shop` or `/#/dashboard` → redirected to `/#/login`.
3. Signed in as Customer, open `/#/login` or `/#/` → redirected to `/#/shop`; open
   `/#/dashboard` → redirected to `/#/shop`.
4. Signed in as Personnel, open `/#/shop` → redirected to `/#/dashboard`.
5. Open `/#/does-not-exist` → NotFound screen with a link back (role home when signed in,
   landing when guest).

### US3 — Role switch

1. Signed in as Customer on `/#/shop`, change the header role switch to `Personnel` → lands on
   `/#/dashboard` showing Personnel role, no re-login.
2. Reload → still Personnel on `/#/dashboard`.
3. Switch back to `Customer` → `/#/shop`.

### US4 — Logout reset (mmc parity)

1. While signed in, seed storage from DevTools:
   `localStorage.setItem('cec:v1:demo-record', '1')`,
   `localStorage.setItem('cec:v1:draft:test', '{}')`,
   `localStorage.setItem('other-app-key', 'keep-me')`.
2. Click Logout → dialog `Logout and reset data?` with the warning list, `Keep data`,
   `Logout and reset`.
3. `Keep data` (or Escape) → dialog closes, still signed in, keys unchanged.
4. Logout → `Logout and reset` → lands on `/#/login`; DevTools shows no `cec:v1:` keys remain
   and `other-app-key` is still `keep-me`; browser Back or `/#/shop` → `/#/login`.

### US5 — CAPSTONE design

Compare side by side with `..\CAPSTONE`:

1. `customer_login/login_form.php` vs `/#/login` card → same card/colors/labels/button/eye
   toggle/back link; role select mirrors `personnel_login/login_form.php`.
2. `index.php` vs `/#/` → same navbar/hero/product grid/branding.
3. `views/customer_view.php` header & `assets/css/customer.css` vs `/#/shop` → dark-blue
   Inter theme, `DKAT Store.` navbar, cyan accent.
4. `views/personnel_view.php` header/sidebar & `assets/css/personnel.css` vs `/#/dashboard` →
   `#003366` header "Welcome, <name>!", `#023a4a` sidebar palette, `#eff2f1` background.
5. Disconnect network / stop the PHP server → all images and fonts (system Arial/Inter fallback
   or bundled CSS) still render from local assets.

## Expected test evidence

- `tests/unit/auth.test.ts`: trim/case-insensitive email, exact password, role-match rejection,
  session creation/validation, `withRole` identity preservation.
- `tests/unit/db.test.ts`: session round-trip, corrupt/partial/unknown-role session discarded and
  removed, `clearAllData` removes only `cec:v1:` keys, drafts cleared, unrelated keys kept,
  storage exceptions tolerated.
- `tests/unit/roles.test.ts`: accounts constants, labels, `homeForRole`/`getLandingRoute`.
- `tests/e2e/login.spec.ts`: US1–US5 critical paths (see scenarios above) including reload
  persistence, guard redirects, role switch persistence, logout dialog both branches, storage
  reset assertions, and design markers.
