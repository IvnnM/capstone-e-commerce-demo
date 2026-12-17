---

description: "Task list for 001-login (Demo Login & Role Access)"
---

# Tasks: Demo Login & Role Access

**Input**: Design documents from `/specs/001-login/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/ui-contract.md`, `quickstart.md`

**Tests**: Required by the project constitution (Principle IV, Test-First — NON-NEGOTIABLE) and
the spec's Independent Tests. Write each test before the code it covers and confirm it fails
first.

**Organization**: Tasks are grouped by user story (US1–US5) so each story is independently
implementable and testable. Format: `[ID] [P?] [Story] Description`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US5)
- Exact file paths are relative to the repository root.

## Path Conventions

Single frontend-only React SPA: `src/`, `tests/unit/`, `tests/e2e/`, `public/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization, tooling, and real CAPSTONE assets/styles

- [x] T001 Create project scaffolding per `plan.md`: `package.json` (scripts `dev`, `build`, `preview`, `test`, `test:e2e`; React 19, react-router-dom 6, bootstrap 5.3, bootstrap-icons 1.11; dev deps vite, @vitejs/plugin-react, typescript, vitest 2, @playwright/test, @types/*), `tsconfig.json` (strict, `noUncheckedIndexedAccess`, `noUnusedLocals`), `vite.config.ts` (`base: './'`, react plugin, port 5173), `vitest.config.ts` (node env, `tests/unit/**/*.test.ts`), `playwright.config.ts` (msedge channel, webServer `npm run dev -- --host 127.0.0.1 --port 5173`), `index.html` (title `DKAT Store`, favicon `/favicon.ico`), `.gitignore`
- [x] T002 [P] Copy real CAPSTONE assets into `public/`: `favicon.ico` → `public/favicon.ico`, `assets/images/logo.png`, `Product1.png`, `Product2.png`, `Product3.png`, `detergent.WebP` → `public/assets/images/`; copy/adapt `assets/css/index.css`, `customer.css`, `personnel.css`, `responsive.css` into `src/styles/capstone/` with asset URLs pointing to `/assets/images/...`
- [x] T003 Run `npm install` and confirm `npm run build` / `npm test` toolchain starts (empty test set allowed at this checkpoint)

**Checkpoint**: Project config + assets ready.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Types, storage, auth logic, context, and shared components every story depends on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [x] T004 Create shared types in `src/types/entities.ts`: `Role = 'Customer' | 'Personnel'`, `DemoAccount { name, email, password, role }`, `Session { email, name, role, loggedInAt }`, `LoginResult = 'ok' | 'invalid' | 'storage-error'`
- [x] T005 [P] [US-foundation] Write unit tests first (must fail): `tests/unit/helpers.ts` (`MemoryStorage`, `installMemoryStorage`), `tests/unit/db.test.ts` (session round-trip, corrupt/partial/unknown-role session discarded and key removed, `clearAllData` removes only `cec:v1:` keys, `clearAllDrafts` only `cec:v1:draft:` keys, unrelated keys preserved, storage exceptions swallowed), `tests/unit/roles.test.ts` (accounts, labels, `homeForRole`, `getLandingRoute`), `tests/unit/auth.test.ts` (email trim/lowercase, exact password, role mismatch rejected, unknown email rejected, `createSession` shape/no expiry, `withRole` keeps identity)
- [x] T006 [P] Implement storage layer per `contracts/ui-contract.md`: `src/data/db.ts` (`STORAGE_PREFIX='cec:v1:'`, `getSession`, `setSession`, `clearSession`, `clearAllData`), `src/data/drafts.ts` (`cec:v1:draft:` helpers, `clearAllDrafts`), `src/data/seed.ts` (`reseedInitialData()` extension point)
- [x] T007 [P] Implement auth logic: `src/auth/roles.ts` (`DEMO_ACCOUNTS` per `data-model.md`, `ROLE_LABELS`, `homeForRole`, `getLandingRoute`), `src/auth/authService.ts` (`authenticate` trims/lowercases email + exact password + role match, `createSession(account, now)`, `withRole(session, role)`)
- [x] T008 Implement `src/auth/AuthContext.tsx`: load session from `getSession()` on init; `login(email, password, role): LoginResult` (authenticate → `createSession` → `setSession` catching storage errors → state, return `'invalid'`/`'storage-error'`/`'ok'`); `logout()` runs `clearAllData()` → `clearAllDrafts()` → `reseedInitialData()` → clears state; `switchRole(role)` persists `withRole` session
- [x] T009 [P] Implement shared components: `src/components/Modal.tsx` (accessible dialog: `role="dialog"`, `aria-modal="true"`, `aria-label`, Escape/backdrop/close dismiss, focus handling), `src/components/LogoutDialog.tsx` (title `Logout and reset data?`, mmc body text + list, `Keep data` `data-testid="cancel-logout"`, danger `Logout and reset` `data-testid="confirm-logout"`), `src/components/RoleSwitch.tsx` (`<select aria-label="Active role" data-testid="role-switch">` with Customer/Personnel options)
- [x] T010 Run `npm test` and confirm all foundational unit tests pass; create `src/main.tsx` + `src/index.css` entry that mounts `<App />` with `AuthProvider`

**Checkpoint**: Storage, auth logic, context, and shared components tested and green.

---

## Phase 3: User Story 1 - Sign in with a demo account and stay signed in (Priority: P1) 🎯 MVP

**Goal**: Single `/login` page with role select, two seeded accounts, generic error handling, persistent session, role-based landing to `/shop` or `/dashboard`.

**Independent Test**: Open `/#/login` → sign in as Customer → `/#/shop` → reload stays signed in → sign in as Personnel → `/#/dashboard`; invalid attempts rejected.

- [x] T011 [US1] Write failing e2e tests for US1 in `tests/e2e/login.spec.ts`: login page elements & empty fields (data-testids, no Forgot/Register links, demo accounts box), customer sign-in → `/shop`, personnel sign-in → `/dashboard`, reload persistence, wrong password/unknown email/wrong role generic error + stays signed out, email case/space tolerance, blank/role-missing rejection
- [x] T012 [US1] Implement `src/features/login/LoginPage.tsx` (role select via contract, email/password inputs, eye toggle with `aria-label` switch, `Login` button, Back link to `/`, generic `role="alert"` error, storage failure message, demo accounts info box, redirects to `homeForRole(role)` on success, redirect-if-signed-in handled by guard)
- [x] T013 [US1] Implement minimal `src/features/shop/ShopPage.tsx` and `src/features/dashboard/DashboardPage.tsx` placeholders showing signed-in identity (`data-testid="signed-in-user"`), `RoleSwitch`, Logout button (`data-testid="logout"`); mount `AuthProvider` + `HashRouter` route table in `src/app/App.tsx` (temporary routes `/login`, `/shop`, `/dashboard`)
- [x] T014 [US1] Run `npm test` and US1 e2e tests; confirm US1 scenarios pass

**Checkpoint**: US1 fully functional (MVP).

---

## Phase 4: User Story 2 - Role-based screens and route guards (Priority: P1)

**Goal**: Public DKAT landing at `/` for guests, role guards for `/shop` and `/dashboard`, redirects for `/`, `/login`, wrong-role paths, and NotFound fallback.

**Independent Test**: Guest sees landing at `/`, is redirected to `/login` from `/shop`/`/dashboard`; signed-in Customer is redirected from `/login`, `/`, `/dashboard` to `/shop`; unknown route shows NotFound.

- [x] T015 [US2] Add failing e2e tests for US2 in `tests/e2e/login.spec.ts`: landing at `/` for guest with `Staff Login` and CTA buttons both leading to `/login`; guest `/shop` and `/dashboard` → `/login`; signed-in Customer `/login`, `/`, `/dashboard` → `/shop`; signed-in Personnel `/login`, `/`, `/shop` → `/dashboard`; unknown route NotFound with working back link (guest and signed-in)
- [x] T016 [P] [US2] Implement `src/features/landing/LandingPage.tsx` reproducing `..\CAPSTONE\index.php` structure (navbar `DKAT Store.` + `Staff Login` → `/login`; hero heading/subtitle + CTA → `/login`; 2×2 product image grid using `/assets/images/Product*.png`)
- [x] T017 [US2] Implement route guards in `src/app/guards.tsx` (`RequireRole`, `RedirectIfAuthed`, `LandingGate`), `src/app/NotFound.tsx`, and finalize route table in `src/app/App.tsx` (`/`, `/login`, `/shop`, `/dashboard`, `*`) per `contracts/ui-contract.md`
- [x] T018 [US2] Run US2 e2e tests and confirm all redirect scenarios pass

**Checkpoint**: US1 + US2 both work independently.

---

## Phase 5: User Story 3 - Switch role without logging in again (Priority: P2)

**Goal**: Role switch in signed-in headers changes active role, persists, and transfers to the other role's screen without re-login.

**Independent Test**: Customer on `/shop` switches to Personnel → `/dashboard`; reload keeps Personnel on `/dashboard`; switch back → `/shop`; no role switch visible to guests.

- [x] T019 [US3] Add failing e2e tests for US3 in `tests/e2e/login.spec.ts`: switch Customer → Personnel transfers to `/dashboard` and header reflects Personnel; refresh keeps switched role & screen; switch back to Customer → `/shop`; role switch absent on guest landing/login; unit-level coverage of `withRole` already in `tests/unit/auth.test.ts` (assert persistence via `setSession` after switch)
- [x] T020 [US3] Wire `RoleSwitch` in both placeholder headers: on change call `switchRole(next)` then `navigate(homeForRole(next), { replace: true })`; ensure active option reflects `session.role` and identity name stays the signed-in account
- [x] T021 [US3] Run US3 e2e tests and confirm persistence/transfer behavior

**Checkpoint**: US1–US3 functional.

---

## Phase 6: User Story 4 - Log out and reset demo data (Priority: P2)

**Goal**: Logout opens mmc-style "Logout and reset data?" dialog; `Keep data`/dismiss keeps session & data; `Logout and reset` wipes all `cec:v1:` keys (records, drafts, session), re-seeds, leaves unrelated keys, and redirects to `/login`.

**Independent Test**: Seed `cec:v1:demo-record`, `cec:v1:draft:test`, `other-app-key`; Logout → dialog text/actions; `Keep data` → unchanged; Logout → `Logout and reset` → `/login`, no `cec:v1:` keys remain, `other-app-key` still present, Back/protected routes redirect to `/login`.

- [x] T022 [US4] Add failing e2e tests for US4 in `tests/e2e/login.spec.ts`: Logout opens dialog with title, warning list, `Keep data`, `Logout and reset`; `Keep data` and Escape dismiss without data change; `Logout and reset` clears all `cec:v1:` keys including drafts/session and re-seeds (no leftover), preserves unrelated origin keys, lands on `/login`; browser Back or `/#/shop` after logout → `/login`; signing in again works and shows logged-in state
- [x] T023 [US4] Wire `LogoutDialog` into both placeholder screens' Logout buttons; confirm dialog confirm handler calls `logout()` and navigates to `/login`; verify `reseedInitialData()` is invoked in the logout pipeline
- [x] T024 [US4] Run US4 e2e tests and confirm both dialog branches and storage assertions pass

**Checkpoint**: Session lifecycle complete (sign-in → guards → switch → logout reset).

---

## Phase 7: User Story 5 - Recognizable CAPSTONE design (Priority: P2)

**Goal**: Every screen matches the real CAPSTONE design (login card, landing, customer storefront placeholder, personnel placeholder) with bundled DKAT assets and no dead links.

**Independent Test**: Side-by-side comparison with `..\CAPSTONE` screens; e2e/visual markers confirm classes, colors, assets, and absence of Forgot/Register links.

- [x] T025 [US5] Add e2e design assertions in `tests/e2e/login.spec.ts` (or `tests/e2e/design.spec.ts`): login card structure/classes & computed background/button colors, landing navbar/hero/product images loaded from local `/assets/images/`, shop page `custom-navbar` + dark-blue body + signed-in name, dashboard page `#003366` header "Welcome," + sidebar palette + signed-in name, favicon/logo reachable, no "Forgot Password?"/"Register here" text
- [x] T026 [P] [US5] Style `LoginPage` to match `..\CAPSTONE\customer_login\login_form.php` card (white 400px card, `#f0f0f0` page, Arial, back arrow link, centered heading, bold labels, `#007bff` button, eye toggle) + personnel Role select styling in `src/features/login/login.css`
- [x] T027 [P] [US5] Style `LandingPage` with `src/styles/capstone/index.css` + `src/features/landing/landing.css` to match `index.php` (fixed navbar, hero, product grid, real product images)
- [x] T028 [P] [US5] Style `ShopPage` placeholder using adapted `customer.css` (dark-blue gradient body, Inter, `custom-navbar` with `DKAT Store.` brand, signed-in name + `RoleSwitch` + Logout) in `src/features/shop/shop.css`
- [x] T029 [P] [US5] Style `DashboardPage` placeholder using adapted `personnel.css` (`#eff2f1` body, `#003366` header "Welcome, <name>!", `#023a4a` sidebar panel with active `#2d8d79`, signed-in name + `RoleSwitch` + Logout) in `src/features/dashboard/dashboard.css`
- [x] T030 [US5] Run US5 design tests + manual side-by-side verification per `quickstart.md` US5; fix visual mismatches

**Checkpoint**: All five user stories pass.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [x] T031 [P] Accessibility sweep: labels/htmlFor on every input, `aria-label` on icon buttons, `role="alert"` errors, dialog `aria-modal` + focus on open + Escape/backdrop dismiss, visible focus states, keyboard tab order across login/dialog/role switch
- [x] T032 [P] Resilience sweep: storage unavailable/full on sign-in shows clear message with no half-signed-in state; corrupted `cec:v1:session` falls back to guest; rapid double-submit only navigates once; unknown route NotFound back link works for guest and signed-in states
- [x] T033 Run full quality gates and fix any failures: `npm test`, `npm run test:e2e`, `npm run build`; execute `quickstart.md` manual scenarios and record evidence in the final report
- [x] T034 Commit feature work on branch `001-login` (tasks, tests, source) and report completion with test evidence

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies; T002 parallel with T001.
- **Foundational (Phase 2)**: depends on Setup; T005/T006/T007 can run in parallel once T004 exists; T008 depends on T006+T007; T009 independent (`Modal`/`LogoutDialog` primitives); T010 closes the phase.
- **User Stories (Phases 3–7)**: all depend on Foundational.
  - US1 (Phase 3) is the MVP; US2 builds route guards + landing; US3 extends headers; US4 wires logout dialog; US5 styles all screens against CAPSTONE.
  - US1's placeholder pages (T013) are intentionally minimal; US5 is the styling pass over them.
- **Polish (Phase 8)**: depends on US1–US5.

### Within Each User Story

- Tests are written first and MUST fail before implementation (T011→T012/T013, T015→T016/T017, T019→T020, T022→T023, T025→T026–T029).
- Storage/auth logic before context; context before pages; pages before styling.

### Parallel Opportunities

- T002 with T001; T005/T006/T007 together; T016 with guard work where files don't overlap; T026–T029 styling tasks run in parallel (different CSS/feature files); T031/T032 in parallel.

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 Setup → 2. Phase 2 Foundational → 3. Phase 3 US1 → **validate**: sign in as both demo accounts, reload persistence, invalid attempts → demo-ready login.

### Incremental Delivery

1. Foundation ready → 2. US1 (login + persistent session) → 3. US2 (landing + guards) → 4. US3 (role switch) → 5. US4 (logout reset) → 6. US5 (CAPSTONE design) → 7. Polish + gates.

### Notes

- `[P]` = different files, no dependency on another incomplete task.
- `[US1]`–`[US5]` labels map tasks to spec user stories for traceability.
- Verification gate before completion: `npm test`, `npm run test:e2e`, `npm run build` all green (constitution).
- Commit on branch `001-login`; never commit feature work directly to `main`.
