# Phase 0 Research: Demo Login & Role Access

**Feature**: `001-login` | **Date**: 2026-12-18

All technical unknowns were resolved from the two reference projects (`mmc-project-tracking-demo`
for behavior, `..\CAPSTONE` for visuals) and the approved spec; no NEEDS CLARIFICATION remains.

## R1. Stack and tooling

- **Decision**: React 19 + TypeScript 5.6 + Vite 5, Bootstrap 5.3 + Bootstrap Icons 1.11,
  React Router 6 (`HashRouter`), Vitest 2 (unit), Playwright (e2e, `msedge` channel), mirroring
  `mmc-project-tracking-demo`'s `package.json`, `tsconfig.json`, `vite.config.ts`,
  `vitest.config.ts`, and `playwright.config.ts`.
- **Rationale**: The mmc demo already proves this toolchain in the same local environment; the
  constitution fixes the stack; `HashRouter` + `base: './'` lets the built bundle be opened from
  any static host without rewrite rules, and route paths (`/login`, `/shop`, `/dashboard`)
  remain the app-level routes.
- **Alternatives considered**: BrowserRouter (needs server fallback/rewrites on static hosts —
  rejected); adding a state library or CSS framework beyond Bootstrap (unneeded for 5 routes —
  rejected by Principle V).

## R2. Seeded demo accounts and authentication

- **Decision**: `src/auth/roles.ts` owns the constants:
  - `customer@demo.example` / `demo` → role `Customer`, display name `Demo Customer`
  - `personnel@demo.example` / `demo` → role `Personnel`, display name `Demo Personnel`
  `authenticate(email, password, role)` trims and lowercases the email, compares the password
  exactly, and requires `role === account.role`; it returns the matching `DemoAccount` or
  `null`. Any failure produces one generic error in the UI.
- **Rationale**: Mirrors mmc's `authService.authenticate` (trim/lowercase email, exact
  password) extended with the role match required by FR-002/FR-003; keeps accounts inspectable
  in code for the demo.
- **Alternatives considered**: Hashing passwords client-side (security theater with no backend
  — rejected); separate two-page logins (user chose a single `/login` page with role select —
  rejected).

## R3. Session shape and persistence

- **Decision**: Session `{ email, name, role, loggedInAt }` stored as JSON under
  `cec:v1:session` via `src/data/db.ts`. `parseSession(raw)` validates: object, known role
  (`Customer` | `Personnel`), non-empty `email`/`name`, valid ISO `loggedInAt`; invalid or
  malformed values are removed and treated as signed out. No expiry field or timer — the session
  lasts until logout reset or browser storage clearing.
- **Rationale**: Same shape philosophy as mmc's session (persisted via `setSession`/`getSession`,
  validation on read, corrupt value removed) without mmc's 10-year `expiresAt`, per approved
  decision Q11.
- **Alternatives considered**: Keeping `expiresAt` (rejected — user chose "until Logout");
  `sessionStorage` (rejected — would not survive restarts).

## R4. In-app role switch

- **Decision**: `withRole(session, role)` returns `{ ...session, role }` (identity unchanged,
  active role changed). `AuthContext.switchRole(role)` persists the updated session and the
  screen that triggered the switch navigates to `homeForRole(role)` (`/shop` ↔ `/dashboard`).
  A `RoleSwitch` `<select>` (labeled "Active role", options Customer/Personnel) sits in the
  signed-in header of both placeholder screens.
- **Rationale**: Mirrors mmc's `switchRole` (same user, role changes without re-login) and FR-009
  ("update the active role, persist, transfer to that role's screen"). Identity (`name`,
  `email`) stays that of the signed-in account so the session stays coherent.
- **Alternatives considered**: Swapping the whole account on switch (would contradict FR-005's
  stored user identity — rejected).

## R5. Logout "Logout and reset data?" flow (mmc parity)

- **Decision**: Header Logout opens `LogoutDialog` (built on the generic accessible `Modal`,
  mirroring mmc's `Modal.tsx` pattern: `role="dialog"`, `aria-modal="true"`, Escape/backdrop/close
  dismiss). Content mirrors mmc's actual strings:
  - Title: `Logout and reset data?`
  - Body: "Logging out will permanently delete the changes you made in this browser:" followed by
    the list of demo data (saved changes and unsaved form drafts) and "The initial demo data
    will be restored. Your added or edited records cannot be recovered."
  - Actions: `Keep data` (outline-secondary, dismiss) and `Logout and reset` (danger).
  Confirming runs `logout()`: `clearAllData()` → `clearAllDrafts()` → `reseedInitialData()` →
  session state `null` → React Router redirects to `/login`.
  `clearAllData()` removes only keys starting with `cec:v1:` (best-effort, try/catch per key,
  like mmc's `clearAllData`). Drafts live under `cec:v1:draft:<key>` so the single prefix covers
  everything. `reseedInitialData()` in `src/data/seed.ts` is the extension point that writes
  seeded demo data; in this slice the only seed is the demo accounts in code (`INITIAL_SEED`
  collections are empty), so it is a safe no-op until later specs add seeded records.
- **Rationale**: Literal parity with mmc's logout UX and data reset (verified in its
  `Layout.tsx`, `AuthContext.tsx`, `db.ts`, `drafts.ts`, `seed.ts`); keeps drafts inside the
  `cec:v1:` namespace as the constitution requires.
- **Alternatives considered**: mmc's separate `pgd:draft:v1:` prefix (rejected — constitution
  puts all demo data under `cec:v1:`); clearing only the session (superseded by user request).

## R6. Routing and guards

- **Decision**: Table in `contracts/ui-contract.md`. Guards are route-level components:
  - `RequireRole` (props: expected `Role`): no session → `<Navigate to="/login" replace />`;
    session role ≠ expected → `<Navigate to={homeForRole(session.role)} replace />`; else
    children. `/shop` uses `expected="Customer"`, `/dashboard` uses `expected="Personnel"`.
  - `RedirectIfAuthed`: session → redirect to `homeForRole(session.role)`; else children
    (`/login`).
  - `/` uses `LandingGate`: session → redirect to role home; guest → `LandingPage`.
  - `*` → `NotFound` with a link to role home (signed in) or `/` (guest).
- **Rationale**: Enforces guards in the routing layer (constitution Principle II) and matches
  mmc's `ProtectedLayout`/`SuperAdminOnly` pattern.
- **Alternatives considered**: Per-page `useEffect` redirects (flash of protected content on
  first paint — rejected).

## R7. CAPSTONE design fidelity

- **Decision**: Copy from `..\CAPSTONE` into this repo (no runtime dependency on the PHP app):
  - Assets → `public/assets/images/`: `logo.png`, `Product1.png`, `Product2.png`,
    `Product3.png`, `detergent.WebP` (hero/storefront), plus `favicon.ico` → `public/favicon.ico`.
  - CSS → `src/styles/capstone/`: `index.css` (landing: Inter, fixed navbar, hero, product grid,
    `#007bff`/cyan accents), `customer.css` (storefront chrome: Inter, `#003366` dark-blue
    gradient body, `--accent-color: #17e6e6`, custom navbar, `.btn-nav`), `personnel.css`
    (personnel page), `responsive.css`; asset URLs rewritten to `/assets/images/...`; unused
    PHP-page rules harmless.
  - `LoginPage`: reproduce `customer_login/login_form.php`'s inline card styles (`.login-container`
    400px white card on `#f0f0f0`, Arial, `.back-button` arrow top-left, centered `h2`, bold
    labels, `.password-container` + `.password-toggle` eye icon, `#007bff` full-width button) plus
    the personnel form's Role select (`<option value="" disabled selected>Select your role</option>`
    then Customer/Personnel). No Forgot Password / Register links. Demo-account info box beneath
    the form listing both accounts (email, password, role).
  - `LandingPage`: `index.php` structure — fixed navbar with `DKAT Store<span>.</span>` brand and
    `Staff Login` button (`→ /login`), hero (`DKAT Chlorine and Swimming Pool Supply Trading`,
    supporting paragraph, CTA button to `/login`), 2×2 product image grid (Product1/2/3).
  - `ShopPage` placeholder: customer chrome (`custom-navbar` with `DKAT Store.` brand, nav links
    styled like the real storefront, signed-in name, `RoleSwitch`, Logout) over the dark-blue
    `customer.css` body, with a simple placeholder card message.
  - `DashboardPage` placeholder: personnel chrome (`personnel.css` look: `#003366` top header
    "Welcome, <name>!", sidebar/nav styling from `includes/personnel/sidebar.php` palette
    `#023a4a` / `#2d8d79`, signed-in name, `RoleSwitch`, Logout) with a simple placeholder card.
- **Rationale**: Satisfies Principle III and US5 using the actual project sources as the design
  reference; bundling avoids runtime coupling to the PHP app.
- **Alternatives considered**: Recreating styles from memory (rejected — risk of divergence);
  iframe-embedding the PHP pages (rejected — requires backend, out of scope).

## R8. Test strategy

- **Decision**: Unit tests (Vitest, node env, `MemoryStorage` from `tests/unit/helpers.ts`, same
  pattern as mmc) cover `authService` (matching, casing/trim, wrong password/role, session
  creation/validation/role switch), `db` (`cec:v1:` reads/writes, corrupt-session discard,
  `clearAllData` leaves unrelated keys, drafts clearing), and `roles` (labels, landing paths).
  Playwright e2e (`tests/e2e/login.spec.ts`, `msedge` channel, config copied from mmc with
  `baseURL http://127.0.0.1:5173`) covers US1–US5: login/invalid cases, session persistence
  after reload, guard redirects, role switch persistence, logout dialog (Keep data vs Logout and
  reset with pre-seeded keys + unrelated key check), landing/login/logout critical paths, and
  key visual markers (classes/content) for the CAPSTONE design.
- **Rationale**: Mirrors mmc's split and the constitution's Test-First principle; test ids
  defined in `contracts/ui-contract.md` so e2e is stable.
- **Alternatives considered**: React Testing Library (extra dependency; Playwright covers UI —
  rejected for this slice).

## R9. Accessibility & error handling details

- **Decision**: Every input has a `<label htmlFor>`; role select is required; errors render in an
  `alert-danger` box with `role="alert"`; password toggle is a `<button type="button">` with
  `aria-label` toggling between "Show password"/"Hide password"; modal focuses its dialog on
  open, closes on Escape/backdrop/close button; storage write failures (`setItem` throws) surface
  a clear "Your session could not be saved in this browser." message and leave the user signed
  out (no half-signed-in state).
- **Rationale**: Covers FR-004, FR-013, FR-015 and edge cases in the spec.
- **Alternatives considered**: Native Bootstrap JS modals (needs bootstrap bundle JS; custom
  modal already proven in mmc — rejected).
