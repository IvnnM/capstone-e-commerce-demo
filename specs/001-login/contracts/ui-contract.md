# UI Contract: Demo Login & Role Access

**Feature**: `001-login` | **Date**: 2026-12-18

## Route Contract

Routes are React Router paths inside a `HashRouter` (URLs appear as `/#/login`, `/#/shop`,
`/#/dashboard`).

| Path | Guest | Signed in as Customer | Signed in as Personnel |
|------|-------|-----------------------|------------------------|
| `/` | Landing page (US2) | redirect → `/shop` | redirect → `/dashboard` |
| `/login` | Login page (US1) | redirect → `/shop` | redirect → `/dashboard` |
| `/shop` | redirect → `/login` | Shop placeholder | redirect → `/dashboard` |
| `/dashboard` | redirect → `/login` | redirect → `/shop` | Dashboard placeholder |
| `*` | NotFound, link → `/` | NotFound, link → `/shop` | NotFound, link → `/dashboard` |

All redirects use `replace` semantics (browser Back never returns to a screen the user is no
longer allowed to see).

## Login Page Contract (`/login`)

Required elements, labels, and test ids (`data-testid` values follow mmc conventions):

| Element | Label / text | `data-testid` | Behavior |
|---------|--------------|---------------|----------|
| Back link | arrow icon + `Back` → `/` | `login-back` | navigates to `/` |
| Heading | `Login` (single shared login card) | — | — |
| Role select (required) | label `Role:`; placeholder option `Select your role` (disabled, no value, initially selected); options `Customer`, `Personnel` | `login-role` | must be chosen explicitly |
| Email input (required, `type="email"`) | label `Email Address:` | `login-email` | starts empty |
| Password input (required) | label `Password:` | `login-password` | starts empty |
| Password toggle (button) | eye icon, `aria-label` "Show password" / "Hide password" | `login-toggle-password` | flips input type |
| Submit button | `Login` (blue `#007bff` full-width) | `login-submit` | authenticates |
| Error box | generic error, `role="alert"` | `login-error` | shown on failed submit / storage failure |
| Demo accounts box | lists both accounts: email, password, role | `demo-accounts` | static info |

Behavior:
- Submit calls `login(email, password, role)`; on success `navigate(homeForRole(role), { replace: true })`.
- Failure message (single generic string):
  `Invalid credentials or role. Use one of the demo accounts listed below.`
- Storage failure message: `Your session could not be saved in this browser.`
- Validation: rely on HTML `required`/`type=email` plus an explicit "Select your role" check that
  shows the generic error if no role is chosen.
- No "Forgot Password?" or "Register here" links exist anywhere.

## Signed-In Header Contract (both placeholder screens)

| Element | Test id | Behavior |
|---------|---------|----------|
| Signed-in identity | `signed-in-user` | shows display name + role label |
| Role switch (`<select aria-label="Active role">`) | `role-switch` | options `Customer`, `Personnel`; current active role selected; changing it calls `switchRole(next)` then navigates to `homeForRole(next)` |
| Logout button | `logout` | opens Logout dialog |
| Logout dialog | `role="dialog"`, `aria-modal="true"`, accessible name `Logout and reset data?` | — |
| Dialog body | — | "Logging out will permanently delete the changes you made in this browser:" + list (`Saved demo records and changes`, `Unsaved form drafts`) + "The initial demo data will be restored. Your added or edited records cannot be recovered." |
| `Keep data` button | `cancel-logout` | closes dialog; stays signed in; no data change |
| `Logout and reset` button (danger) | `confirm-logout` | clears all `cec:v1:` keys, reseeds, ends session, redirects `/login` |
| Close (`×`) button / backdrop / Escape | — | same as Keep data |

## Storage Contract (`src/data/db.ts`)

- Prefix constant: `STORAGE_PREFIX = 'cec:v1:'`; session key `cec:v1:session`; draft key prefix
  `cec:v1:draft:`.
- `getSession(): Session | null` — parse + validate (see `data-model.md`); invalid → remove key,
  return `null`.
- `setSession(session): void` — JSON write under `cec:v1:session`; throws are surfaced to caller
  (`AuthContext.login` catches → returns storage failure; no state change).
- `clearSession(): void` — best-effort remove of session key.
- `clearAllData(): void` — removes every key starting with `cec:v1:` best-effort; never throws.
- `clearAllDrafts(): void` — removes every key starting with `cec:v1:draft:` best-effort.
- `reseedInitialData(): void` — writes seeded demo collections (none in this slice).
- Logout order: `clearAllData()` → `clearAllDrafts()` → `reseedInitialData()` → clear in-memory
  session → navigate `/login`.

## Auth Contract (`src/auth/`)

- `DEMO_ACCOUNTS`: the two accounts from `data-model.md`.
- `authenticate(email, password, role): DemoAccount | null` — trim/lowercase email, exact
  password, exact role match.
- `createSession(account, now = new Date()): Session` — `{ email, name, role, loggedInAt }`.
- `withRole(session, role): Session` — identity preserved, `role` replaced.
- `homeForRole(role): '/shop' | '/dashboard'`.
- `getLandingRoute(session): string` — role home for signed-in, `/login` otherwise.
- `AuthContext` value: `{ session, role, isAuthenticated, login(email, password, role): 'ok' |
  'invalid' | 'storage-error', logout(), switchRole(role) }`.

## Visual Contract (CAPSTONE fidelity)

- **Login page**: page background `#f0f0f0`, Arial; `.login-container` white card max-width
  400px, centered, padding 20px, border-radius 8px, shadow; `.back-button` absolute top-left
  20px with `bi-arrow-left`; centered `h2`; bold labels; full-width inputs with `#007bff` focus
  ring; `.password-toggle` absolutely positioned eye icon (`bi-eye` / `bi-eye-slash`);
  `.btn-login` `#007bff` → hover `#0056b3`; error uses `.alert.alert-danger`; demo accounts box
  neutral info styling (Bootstrap `alert-info`-like) under the card/form.
- **Landing (`/`)**: source `..\CAPSTONE\index.php` + `assets/css/index.css`: fixed navbar with
  `DKAT Store.` brand and `Staff Login` `.btn-nav` → `/login`; hero `.hero-section` with
  `DKAT Chlorine and Swimming Pool Supply Trading`, supporting text, `Sign In`/`View Store`
  CTA → `/login`; 2×2 rounded product image grid using `Product1.png`, `Product2.png`,
  `Product3.png` from `/assets/images/`.
- **Shop placeholder (`/shop`)**: `customer.css` imported: body dark-blue gradient
  (`#003366` → `#001a33`), Inter; `custom-navbar` with `DKAT Store<span>.</span>` brand; nav
  links (`Home`, `Shop`, `My Cart` as non-functional labels or omitted dead links — show only
  valid destinations); signed-in name, `RoleSwitch`, Logout styled with `.btn-nav`/link styles;
  placeholder card below with title "Shop" and a message that the storefront arrives in a later
  slice plus `Signed in as <name> (<role>)`.
- **Dashboard placeholder (`/dashboard`)**: `personnel.css` imported: `body` `#eff2f1`, Inter;
  top header bar `#003366` with "Welcome, <name>!"; sidebar-style dark panel `#023a4a` (active
  item `#2d8d79`, hover scale like `includes/personnel/sidebar.php`) containing signed-in
  identity, `RoleSwitch`, and Logout; placeholder card with title "Dashboard" and message that
  personnel modules arrive in a later slice.
- **Assets**: `/favicon.ico`, `/assets/images/logo.png`, `/assets/images/Product1.png`,
  `/assets/images/Product2.png`, `/assets/images/Product3.png` (copied from `..\CAPSTONE`);
  `index.html` title `DKAT Store`, favicon link.
