# Feature Specification: Demo Login & Role Access

**Feature Branch**: `001-login`

**Created**: 2026-12-18

**Status**: Draft

**Input**: User description: "First spec for login based on the mmc-project-tracking-demo localStorage auth pattern — login and localStorage only, backend removed; initial setup for the CAPSTONE e-commerce demo keeping the real CAPSTONE front-end design"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign in with a demo account and stay signed in (Priority: P1)

A guest opens the demo and signs in on a single login page by choosing a role and entering one of the demo accounts shown on the page. A successful sign-in takes them to the screen for that role, and their session survives page refreshes and browser restarts until they log out.

**Why this priority**: Without a working sign-in and persistent session, no other demo screen can be reached or demonstrated.

**Independent Test**: Open the login page, sign in with the Customer demo account → land on the Customer screen → refresh and stay signed in → log out → sign in with the Personnel demo account → land on the Personnel screen.

**Acceptance Scenarios**:

1. **Given** a signed-out visitor opens the login page, **When** the page loads, **Then** they see a role selector with no role preselected, empty email and password fields, a password show/hide toggle, a Sign in button, a Back link to the landing page, and an info box listing both demo accounts (email, password, role); every control has a visible label and is reachable by keyboard.
2. **Given** the Customer demo account (`customer@demo.example` / `demo`) is entered with the Customer role selected, **When** the visitor submits the form, **Then** they are signed in and taken to `/shop`, where the header shows their name and the Logout control.
3. **Given** the Personnel demo account (`personnel@demo.example` / `demo`) is entered with the Personnel role selected, **When** the visitor submits the form, **Then** they are signed in and taken to `/dashboard`, where the header shows their name and the Logout control.
4. **Given** a signed-in user, **When** they refresh the page or reopen the browser, **Then** they are still signed in as the same account and role.
5. **Given** an email with different letter case or surrounding spaces, **When** the visitor signs in with the matching password and role, **Then** sign-in succeeds.
6. **Given** a wrong password, an unknown email, or a valid account with the wrong role selected, **When** the visitor submits the form, **Then** a single generic error message is shown, no session is created, and they stay on the login page.
7. **Given** any field is empty (including role not chosen) or the email is not a valid email address, **When** the visitor tries to submit, **Then** the form is rejected with clear validation feedback and no session is created.

---

### User Story 2 - Role-based screens and route guards (Priority: P1)

Guests see the public DKAT landing page at the site root and can reach the login page from it. Once signed in, users land on the screen for their active role, and cannot reach a screen for the other role or the login page by typing its address until they switch roles.

**Why this priority**: The demo needs clear entry points and must keep each role on its own screen; otherwise the role model is only cosmetic.

**Independent Test**: As a signed-out visitor open `/` (landing), `/shop`, `/dashboard` (both redirect to `/login`); sign in as Customer; try `/login` (redirects to `/shop`), `/` (redirects to `/shop`), `/dashboard` (redirects to `/shop`).

**Acceptance Scenarios**:

1. **Given** a signed-out visitor opens `/`, **When** the landing page loads, **Then** they see the DKAT landing look (DKAT Store navbar with a Staff Login button, hero heading and supporting text, product image grid) and both call-to-action buttons lead to `/login`.
2. **Given** a signed-out visitor requests `/shop` or `/dashboard` directly, **When** the page loads, **Then** they are redirected to `/login` and no protected screen content is shown.
3. **Given** a signed-in Customer, **When** they open `/login` or `/`, **Then** they are redirected to `/shop`.
4. **Given** a signed-in Personnel user, **When** they open `/login` or `/`, **Then** they are redirected to `/dashboard`.
5. **Given** a signed-in Customer, **When** they request `/dashboard` directly, **Then** they are redirected to `/shop` (and the reverse holds for Personnel requesting `/shop`).
6. **Given** a signed-in user opens an unknown address, **When** the page loads, **Then** they see a not-found screen that offers a way back to their role's home.

---

### User Story 3 - Switch role without logging in again (Priority: P2)

A signed-in user changes their active role with an in-app role switch. The role change takes effect immediately, transfers them to the other role's screen, and persists across refreshes — all without re-entering credentials.

**Why this priority**: Mirrors the mmc demo's role-switch convenience so the demo can show both role views quickly, but it is not required for basic login.

**Independent Test**: Sign in as Customer → `/shop`; use the role switch to choose Personnel → land on `/dashboard` and header shows Personnel; refresh → still Personnel on `/dashboard`; switch back to Customer → `/shop`.

**Acceptance Scenarios**:

1. **Given** a signed-in Customer on `/shop`, **When** they change the role switch to Personnel, **Then** their active role becomes Personnel, they are transferred to `/dashboard`, and the screen reflects the Personnel role.
2. **Given** a signed-in user has switched roles, **When** they refresh or reopen the browser, **Then** the switched role and its screen are kept.
3. **Given** a signed-in Personnel user on `/dashboard`, **When** they change the role switch to Customer, **Then** they are transferred to `/shop`.
4. **Given** a signed-out visitor, **When** they view any public or login screen, **Then** no role switch is visible or usable.

---

### User Story 4 - Log out and reset demo data (Priority: P2)

A signed-in user logs out from the header. Logout follows the mmc demo's "Logout and reset data?" pattern: a confirmation dialog warns that the demo data saved in this browser (records and unsaved form drafts) will be permanently deleted and the initial demo data restored. Confirming removes every demo-owned stored key, restores the initial demo data, signs the user out, and returns them to `/login`. Choosing "Keep data" keeps the user signed in and changes nothing.

**Why this priority**: Completing the session lifecycle makes the login feature demonstrable end to end, and the confirm-and-reset behavior mirrors the mmc demo so each presentation starts from a clean seeded state.

**Independent Test**: Sign in → activate Logout → confirmation dialog appears → "Keep data" closes it and keeps the user signed in with data intact → Logout again → "Logout and reset" → lands on `/login`, demo-owned data is back to initial seed → browser Back or direct `/shop` redirects to `/login` → sign in again works.

**Acceptance Scenarios**:

1. **Given** a signed-in user on any protected screen, **When** they activate Logout, **Then** a confirmation dialog titled "Logout and reset data?" opens, explaining that changes saved in this browser (demo records and unsaved form drafts) will be permanently deleted and that the initial demo data will be restored, with actions "Keep data" and "Logout and reset" (danger style).
2. **Given** the confirmation dialog is open, **When** the user chooses "Keep data" or dismisses the dialog, **Then** the dialog closes, the user stays signed in on the current screen, and no stored data changes.
3. **Given** the confirmation dialog is open, **When** the user chooses "Logout and reset", **Then** every demo-owned stored key (all records, drafts, and the session) is removed, the initial demo data is restored, and the user is taken to `/login`.
4. **Given** a user has just confirmed logout, **When** they use the browser Back button or open `/shop`/`/dashboard` directly, **Then** they are redirected to `/login`.
5. **Given** a user confirmed logout, **When** they sign in again with either demo account, **Then** sign-in works normally and the demo shows the restored initial data, not any earlier saved changes.
6. **Given** storage keys belonging to other apps exist in the same browser, **When** logout is confirmed, **Then** only demo-owned keys are removed and unrelated keys remain unchanged.

---

### User Story 5 - Recognizable CAPSTONE design (Priority: P2)

Every screen in this slice looks like the real CAPSTONE project: the login card, public landing, customer storefront header, and personnel page styling use the real DKAT branding, fonts, colors, layout, and images.

**Why this priority**: The demo exists to present the capstone's actual interface; a generic-looking demo would misrepresent the project.

**Independent Test**: Compare each screen side by side against the corresponding real CAPSTONE screen (`customer_login/login_form.php`, `personnel_login/login_form.php`, `index.php`, customer storefront, personnel page); colors, typography, card layout, and branding imagery match.

**Acceptance Scenarios**:

1. **Given** the login page, **When** it is compared with the real CAPSTONE login form, **Then** it shows the same centered white card on the light grey page background, same title treatment, bold field labels, full-width blue Login button, arrow Back link, and eye-icon password toggle.
2. **Given** the login page, **When** the role selector is shown, **Then** it follows the same style as the real personnel login Role field (placeholder "Select your role", choices Customer and Personnel).
3. **Given** the real login pages contain "Forgot Password?" and "Register here" links, **When** the demo login page is shown, **Then** those links are absent (no dead links) and the layout stays clean without them.
4. **Given** the customer placeholder screen at `/shop`, **When** it loads, **Then** it uses the real customer storefront look: dark-blue background, Inter typeface, "DKAT Store." navbar with the signed-in user's name, role switch, and Logout.
5. **Given** the personnel placeholder screen at `/dashboard`, **When** it loads, **Then** it uses the real personnel page look with the same branding, signed-in user's name, role switch, and Logout.
6. **Given** any screen using branding images, **When** it renders with no network connection to the original PHP project, **Then** the real DKAT logo/favicon and product images still display because they are bundled with the demo.

---

### Edge Cases

- Malformed, unknown-role, or partial session data stored locally → treated as signed out; visitor is redirected to `/login` and the bad value is discarded or overwritten.
- Local storage is unavailable or full → the app does not crash; sign-in shows a clear message that the session could not be saved and does not leave the user in a half-signed-in state.
- Signed-in Customer manually enters `/dashboard` (or Personnel enters `/shop`) → redirected to their own role home; only the role switch transfers them across.
- Rapid double-submit of the login form → only one session is created and navigation happens once.
- Back link on the login page while already signed in → lands on role home via the `/` redirect; never shows login form to a signed-in user.
- Unknown address → not-found screen with a link/action back to role home (signed in) or landing/login (guest).
- Logout from `/dashboard` or `/shop` while signed in → confirmation dialog appears; confirming lands on `/login`, and browser Back does not reveal the protected screen.
- Logout dialog dismissed (Keep data, close, or Escape) → user stays signed in on the same screen with all stored data unchanged.
- Confirming logout while local storage is partially unavailable → cleanup is best-effort; the user still ends signed out on `/login` and nothing crashes.
- Switching role then refreshing → stays in switched role, on the matching screen.
- Clearing browser site data → signs the user out (expected for local-only data).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide exactly one login page at `/login`, containing: a required role selector (options Customer and Personnel, placeholder "Select your role", nothing preselected), an email field, a password field with show/hide toggle, a Sign in button, a Back link to `/`, and an info box listing both demo accounts.
- **FR-002**: System MUST authenticate only against two seeded demo accounts:
  - `customer@demo.example` / `demo` — role **Customer**, display name **Demo Customer**
  - `personnel@demo.example` / `demo` — role **Personnel**, display name **Demo Personnel**
  No registration, forgot-password, email-verification, or additional accounts exist.
- **FR-003**: Sign-in MUST require a valid email, a password, and a chosen role. Email comparison MUST ignore leading/trailing spaces and letter case; password comparison MUST be exact. The selected role MUST match the account's assigned role.
- **FR-004**: Failed sign-in attempts MUST show one generic error message that does not reveal whether the email, password, or role was wrong, MUST NOT create a session, and MUST leave the visitor signed out on `/login`.
- **FR-005**: Successful sign-in MUST create a persistent session that stores the user identity (display name, email), the active role, and the sign-in time. The session MUST survive page refreshes and browser restarts and MUST have no expiry timer — it lasts until logout or cleared browser storage.
- **FR-006**: System MUST transfer a signed-in user to the landing screen of their active role: **Customer → `/shop`**, **Personnel → `/dashboard`**.
- **FR-007**: System MUST guard routes: signed-out visitors requesting `/shop` or `/dashboard` are redirected to `/login`; signed-in users requesting `/login` or `/` are redirected to their active role's home; a signed-in user requesting the other role's screen is redirected to their active role's home.
- **FR-008**: System MUST show signed-out visitors the public landing at `/` styled after the real CAPSTONE landing: "DKAT Store." navbar with a Staff Login button, hero heading "DKAT Chlorine and Swimming Pool Supply Trading", supporting text, product image grid, and a sign-in call to action; both buttons lead to `/login`.
- **FR-009**: System MUST show a role switch (Customer ↔ Personnel) on signed-in screens. Changing it MUST update the active role without re-login, persist the new role across refreshes, and transfer the user to that role's screen (`/shop` ↔ `/dashboard`).
- **FR-010**: System MUST provide a Logout control on signed-in screens that opens a confirmation dialog titled "Logout and reset data?" explaining that demo data saved in this browser (records and unsaved form drafts) will be permanently deleted and the initial demo data restored, with actions "Keep data" and "Logout and reset" (danger style). "Keep data" or dismissing the dialog MUST leave the user signed in with no data change. "Logout and reset" MUST remove every demo-owned storage key (records, drafts, and session), restore the initial demo data, and send the user to `/login`; storage keys outside the demo's namespaces MUST NOT be modified.
- **FR-011**: `/shop` MUST be a placeholder Customer screen using the real customer storefront chrome (dark-blue theme, Inter typeface, "DKAT Store." navbar) showing the signed-in user's name, the role switch, Logout, and a simple placeholder message. `/dashboard` MUST be a placeholder Personnel screen using the real personnel page styling with the signed-in user's name, the role switch, Logout, and a simple placeholder message. Neither screen contains real shop, cart, order, or dashboard features yet.
- **FR-012**: System MUST match the real CAPSTONE login design: centered white card on a light grey (`#f0f0f0`) page, Arial typeface, arrow Back link at the top-left of the card, centered title, bold labels, full-width blue (`#007bff`) Login button, and eye-icon password toggle. The role selector MUST follow the real personnel login Role field styling. The "Forgot Password?" and "Register here" links MUST be omitted.
- **FR-013**: System MUST persist all data in browser `localStorage` under the `cec:v1:` key prefix. Malformed or unrecognized stored values MUST be treated as signed out and never crash the app; if storage is unavailable or full, sign-in MUST fail gracefully with a clear message.
- **FR-014**: System MUST be fully client-side: no backend, server API, or network request is needed to sign in; all branding assets (logo/favicon, product images) MUST be bundled with the demo.
- **FR-015**: All interactive controls MUST be keyboard reachable and labeled, and validation/error messages MUST be associated with their fields.

### Key Entities

- **Demo Account**: A seeded demo identity with display name, email, password, and role (Customer or Personnel). Exactly two exist; they are listed on the login page.
- **Session**: The signed-in state persisted locally under the `cec:v1:` namespace: user identity (display name, email), active role (Customer or Personnel), and sign-in timestamp. Survives refreshes and restarts; cleared by a confirmed Logout (full demo reset) or browser storage clearing.
- **Draft**: Unsaved form input stored locally under the demo's storage namespace; wiped together with all other demo-owned data on a confirmed Logout.
- **Initial Demo Data**: The seeded starting dataset restored on every confirmed Logout (the two demo accounts in this slice, plus seeded records from later specs).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time visitor can go from the landing page to the correct role screen in under 30 seconds using the demo accounts shown on the login page.
- **SC-002**: 100% of page reloads while signed in keep the user signed in, on the active role's screen; after a role switch, 100% of reloads keep the switched role and its screen.
- **SC-003**: All guard cases behave correctly: signed-out requests to `/shop` or `/dashboard` redirect to `/login`; signed-in requests to `/login` or `/` redirect to the role home; signing in with the other role selected never succeeds.
- **SC-004**: Zero dead or placeholder links: the login page and landing have no "Forgot Password?" or "Register here" links, and every visible link or button leads to a working destination.
- **SC-005**: Wrong credentials or mismatched role attempts never produce a signed-in state (0 of tested attempts create a session).
- **SC-006**: After a confirmed logout, no protected screen is reachable via direct address or browser Back; 100% of demo-owned stored keys are reset to the initial seeded state (earlier saved changes and drafts gone), while 100% of keys outside the demo's namespaces remain unchanged.
- **SC-007**: Every screen becomes usable in under 1 second on a standard desktop browser.
- **SC-008**: Side-by-side comparison against the real CAPSTONE login, landing, customer storefront, and personnel screens shows matching colors, typography, layout, and DKAT branding assets on every screen in this slice.

## Assumptions

- This is a demo-only authentication layer: credentials are visible in the client, and no real security guarantees are claimed.
- Persistence is browser `localStorage` under `cec:v1:`; clearing site data signs the user out.
- Display names for the seeded accounts are "Demo Customer" and "Demo Personnel"; the accounts are shown on the login page so anyone can try both roles.
- The role selector has no default selection and must be chosen explicitly, matching the real personnel login form behavior.
- Only two roles exist in the demo: Customer and Personnel. The real project's separate Employee/Admin split is not reproduced.
- `/shop` and `/dashboard` are placeholders only; product catalog, cart, checkout, and management modules come in later specs.
- The `mmc-project-tracking-demo` login pattern (seeded demo credentials, demo accounts listed on the login page, localStorage session, in-app role switch, confirmed "Logout and reset data?" logout) is the behavioral reference; the real `CAPSTONE` project (`customer_login/login_form.php`, `personnel_login/login_form.php`, `index.php`, `assets/css/customer.css`, `assets/css/personnel.css`, `assets/images/*`) is the visual reference.
- Logout mirrors the mmc demo: a confirmation dialog ("Logout and reset data?" with "Keep data" and "Logout and reset"), then all demo-owned data and drafts are wiped, the initial demo data is re-seeded, and the user is signed out. In this slice the only seeded data is the two demo accounts; seeded records added by later specs are restored by the same reset.
- Desktop browsers are the primary target; mobile is best-effort for this slice.
