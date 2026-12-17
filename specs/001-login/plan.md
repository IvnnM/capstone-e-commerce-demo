# Implementation Plan: Demo Login & Role Access

**Branch**: `001-login` | **Date**: 2026-12-18 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-login/spec.md`

## Summary

Build the first slice of the capstone e-commerce demo: a browser-only login and role-access
layer modeled on `mmc-project-tracking-demo`'s localStorage auth (two seeded demo accounts,
persistent session under `cec:v1:`, in-app Customer ↔ Personnel role switch, and the mmc
"Logout and reset data?" confirmation flow that wipes demo data and re-seeds it), wrapped in the
real `..\CAPSTONE` front-end design (DKAT login card, `index.php` landing, customer storefront
chrome for `/shop`, personnel chrome for `/dashboard`). No backend is used; every screen is
served from a static React + Vite bundle.

## Technical Context

**Language/Version**: TypeScript 5.6, React 19, Vite 5 (Node.js 20+)

**Primary Dependencies**: `react`, `react-dom`, `react-router-dom` 6 (HashRouter), `bootstrap`
5.3 + `bootstrap-icons` 1.11; dev: `vite`, `@vitejs/plugin-react`, `typescript`, `vitest` 2,
`@playwright/test`, `@types/react`, `@types/react-dom`, `@types/node`

**Storage**: browser `localStorage` under the `cec:v1:` prefix (`cec:v1:session`,
`cec:v1:draft:<key>`, future collection keys)

**Testing**: Vitest unit tests (`tests/unit`, node env, in-memory `Storage` mock) and Playwright
e2e tests (`tests/e2e`, chromium via `msedge` channel, Vite dev server on 127.0.0.1:5173)

**Target Platform**: desktop Chrome, Edge, Firefox, Safari; static build with `base: './'`
(HashRouter so no server rewrite rules are needed); mobile best-effort

**Project Type**: single-page web application, frontend only (`src/` + `tests/`)

**Performance Goals**: every screen usable in under 1 second on a standard desktop browser;
sign-in lands on the role screen immediately

**Constraints**: no backend, remote API, or network request needed for auth; all branding assets
bundled locally (copied from `..\CAPSTONE`, never hotlinked); strict TypeScript
(`noUncheckedIndexedAccess`, `noUnusedLocals`); keyboard-accessible labeled controls

**Scale/Scope**: 2 roles, 2 demo accounts, routes `/`, `/login`, `/shop`, `/dashboard`, `*`;
5 placeholder/public screens; no catalog, cart, or management features in this slice

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Local-First, Durable Data** — PASS: all persistence goes through `src/data/db.ts` under
  `cec:v1:`; malformed/partial values are discarded and never rendered; logout is the confirmed
  "Logout and reset data?" flow that removes every `cec:v1:` key (records, drafts, session),
  calls `reseedInitialData()`, and never touches unrelated origin keys; drafts are namespaced
  `cec:v1:draft:` so one prefix owns everything.
- **II. Demo Auth & Role Integrity** — PASS: only the two seeded accounts authenticate; selected
  role must match the account; session persists with no expiry; guards live in the routing layer
  (`RequireRole`, `RedirectIfAuthed`, landing gate), not in hidden buttons; role switch updates
  the active role, persists it, and navigates to the matching role screen.
- **III. Design Fidelity to the Real CAPSTONE** — PASS: login card styles, landing markup,
  customer/personnel chrome and CSS are copied/adapted from `..\CAPSTONE`; assets copied into
  `public/`; "Forgot Password?" and "Register here" links omitted.
- **IV. Test-First Delivery (NON-NEGOTIABLE)** — PASS: tasks are ordered tests-first — unit tests
  for auth/session/roles/storage and Playwright coverage for US1–US5 before/alongside UI wiring;
  gates are `npm test`, `npm run test:e2e`, `npm run build`.
- **V. Simple, Typed, Accessible UI** — PASS: stack fixed to React 19 + Vite + Bootstrap 5 +
  React Router with TypeScript; no extra runtime dependencies; dialog has role/aria-modal,
  Escape/backdrop dismissal, labeled inputs, visible focus.

**Post-design re-check (Phase 1)**: All gates still pass; no violations to track in Complexity
Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/001-login/
├── plan.md              # This file
├── research.md          # Phase 0 decisions
├── data-model.md        # Phase 1 entities and storage shape
├── quickstart.md        # Phase 1 validation guide
├── contracts/
│   └── ui-contract.md   # Routes, guard matrix, storage keys, test ids, visual rules
├── checklists/
│   └── requirements.md  # Spec quality checklist
├── spec.md              # Feature specification
└── tasks.md             # Phase 2 task breakdown (/speckit.tasks)
```

### Source Code (repository root)

```text
capstone-e-commerce-demo/
├── index.html
├── package.json / package-lock.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── playwright.config.ts
├── .gitignore
├── public/
│   ├── favicon.ico
│   └── assets/images/           # copied from ..\CAPSTONE\assets\images
│       ├── logo.png
│       ├── Product1.png
│       ├── Product2.png
│       ├── Product3.png
│       └── detergent.WebP       # storefront hero image (if kept in placeholder)
├── src/
│   ├── main.tsx
│   ├── index.css                # base/global tweaks only
│   ├── app/
│   │   ├── App.tsx              # AuthProvider + HashRouter + route table
│   │   ├── guards.tsx           # RequireRole, RedirectIfAuthed, LandingGate
│   │   └── NotFound.tsx
│   ├── auth/
│   │   ├── roles.ts             # Role type, DEMO_ACCOUNTS, labels, landing paths
│   │   ├── authService.ts       # authenticate, createSession, withRole, parseSession
│   │   └── AuthContext.tsx      # session state, login, logout, switchRole
│   ├── data/
│   │   ├── db.ts                # cec:v1: storage helpers, session, clearAllData
│   │   ├── drafts.ts            # cec:v1:draft: helpers, clearAllDrafts
│   │   └── seed.ts              # reseedInitialData() extension point
│   ├── components/
│   │   ├── Modal.tsx            # accessible dialog (role=dialog, Escape/backdrop)
│   │   ├── LogoutDialog.tsx     # "Logout and reset data?" flow
│   │   └── RoleSwitch.tsx       # Customer <-> Personnel select for signed-in headers
│   ├── features/
│   │   ├── landing/LandingPage.tsx + landing.css
│   │   ├── login/LoginPage.tsx + login.css
│   │   ├── shop/ShopPage.tsx + shop.css
│   │   └── dashboard/DashboardPage.tsx + dashboard.css
│   ├── styles/capstone/         # adapted copies of CAPSTONE css (customer.css,
│   │                            #   personnel.css, index.css, responsive.css)
│   └── types/
│       └── entities.ts          # Session, Role, DemoAccount, LogoutTarget
└── tests/
    ├── unit/
    │   ├── helpers.ts           # MemoryStorage + installMemoryStorage
    │   ├── auth.test.ts
    │   ├── db.test.ts
    │   └── roles.test.ts
    └── e2e/
        └── login.spec.ts        # US1-US5 critical paths
```

**Structure Decision**: single frontend-only React SPA (Option 1 in the template, adapted to a
Vite app) mirroring the mmc demo layout (`src/app`, `src/auth`, `src/data`, `src/features`,
`src/components`, `tests/unit`, `tests/e2e`) with CAPSTONE styles/assets isolated under
`src/styles/capstone/` and `public/assets/images/`.

## Complexity Tracking

No constitution violations; no complexity exceptions required.
