<!--
Sync Impact Report
Version change: 1.0.0 → 2.0.0
Modified principles: I. Local-First, Durable Data — logout redefined from session-only clear to the
mmc demo's "Logout and reset data?" flow: confirm, wipe all demo-owned data and drafts, restore
initial demo data, then sign out
Added sections: none
Removed sections: none
Follow-up TODOs: none
-->

# Capstone E-Commerce Demo Constitution

## Core Principles

### I. Local-First, Durable Data
All application data MUST persist in browser `localStorage` under the versioned `cec:v1:` namespace.
The demo MUST run with no backend, remote API, or server-side database. Reads and writes MUST
tolerate missing, malformed, or unavailable storage without crashing; invalid records MUST be
discarded or normalized, never rendered as valid data. Schema changes MUST include a migration or
normalization path so existing demo data survives. Logout MUST follow the mmc demo's
"Logout and reset data?" pattern: ask for confirmation, then remove every demo-owned key (all data,
drafts, and the session), restore the initial demo data, and return to a signed-out state. Keys
outside the demo's namespaces MUST NOT be touched. Rationale: browser storage is the only source of
truth, a storage exception must never break the app, and a confirmed logout must give the next demo
session a clean, predictable starting state.

### II. Demo Auth & Role Integrity
Authentication MUST use seeded demo accounts only; self-registration, password recovery, and email
verification are out of scope. There are exactly two roles: **Customer** and **Personnel**.
Credentials MUST be validated against the seeded demo accounts, and sign-in MUST reject a role that
does not match the account. The session MUST persist in `localStorage` across refreshes until
logout. Unauthenticated visitors MUST be redirected from protected routes to `/login`; authenticated
users MUST be redirected away from `/login` and `/` to their role's landing page (Customer →
`/shop`, Personnel → `/dashboard`). The active role MUST switch between Customer and Personnel
without re-login, persist across refresh, and transfer the user to the matching role's screen.
Route guards and role checks MUST be enforced in the routing layer, never assumed from hidden
links or buttons. Rationale: the login and role flow is the backbone every later demo feature
hangs off, and client-side role routing must behave consistently everywhere.

### III. Design Fidelity to the Real CAPSTONE
The demo MUST reproduce the front-end design and DKAT branding of the real CAPSTONE project
(`..\CAPSTONE`): the white 400px login card on the `#f0f0f0` background with Arial, Bootstrap Icons
password eye toggle, and `#007bff` login button; the public landing look of `index.php`; the
customer storefront chrome from `assets/css/customer.css` (Inter, `#003366` dark-blue gradient,
`#17e6e6` accent, "DKAT Store." navbar); and the personnel page styling from
`assets/css/personnel.css`. Real assets (logo, product images) MUST be copied from the CAPSTONE
project, never hotlinked from the PHP app at runtime. New screens MUST NOT invent a divergent
visual language; placeholder pages MUST keep the real chrome. The "Forgot Password?" and
"Register here" links are intentionally omitted until those flows exist. Rationale: the demo exists
to show the capstone's actual interface with a working front-end before wiring the PHP backend.

### IV. Test-First Delivery (NON-NEGOTIABLE)
New behavior MUST start with a failing test. Bug fixes MUST add a regression test that fails before
the fix and passes after it. Unit tests MUST cover auth, session, role, routing, and storage logic;
Playwright tests MUST cover each user story's critical path. A change MUST NOT merge while
`npm test` or the relevant end-to-end suite fails. Non-behavioral changes such as docs or formatting
may skip new tests. Rationale: auth and role routing carry the highest regression risk in the demo,
and tests are the only repeatable proof.

### V. Simple, Typed, Accessible UI
Application code MUST be TypeScript and MUST keep the React 19 + Vite + Bootstrap 5 + React Router
stack. New runtime dependencies MUST be justified against the standard library and existing
packages; unused or speculative abstractions MUST NOT be added. Interactive controls MUST be
keyboard reachable and labeled, and every screen MUST meet the one-second load target on a standard
desktop browser. Rationale: a small dependency surface keeps the demo maintainable, and
accessibility is part of a usable e-commerce interface.

## Technical Constraints

- **Stack**: React 19, TypeScript, Vite, Bootstrap 5 (5.3.x), Bootstrap Icons, and React Router.
  Node.js 20 or later.
- **Architecture**: browser-only. No backend, remote API, or server-side database.
- **Persistence**: `localStorage` keyed under `cec:v1:`. Session values are JSON and MUST be
  validated on read; malformed storage MUST fall back to a signed-out state. Logout clears every
  key owned by the demo (including drafts and the session), restores the initial demo data, and
  leaves keys outside the demo's namespaces alone, mirroring `mmc-project-tracking-demo`'s
  confirmed "Logout and reset data?" flow.
- **Auth**: exactly two seeded demo accounts — `customer@demo.example` / `demo` (Customer) and
  `personnel@demo.example` / `demo` (Personnel). Session lasts until logout with no expiry timer.
  Login page fields start empty; the demo accounts are listed on the login page.
- **Design source**: `..\CAPSTONE` (`customer_login/login_form.php`,
  `personnel_login/login_form.php`, `index.php`, `assets/css/customer.css`,
  `assets/css/personnel.css`, `assets/images/*`). Assets are copied into this project.
- **Verification**: `npm test`, `npm run test:e2e`, and `npm run build` MUST pass before merge.
- **Targets**: current desktop Chrome, Edge, Firefox, and Safari. Mobile is best-effort for v1.

## Development Workflow & Quality Gates

- Every feature MUST have `specs/<feature>/spec.md`, `plan.md`, and `tasks.md` before implementation.
- Feature work MUST use a branch. Direct commits to the default branch are not allowed.
- Review MUST verify requirement traceability, session/role behavior, design fidelity, and test
  evidence.
- Generated Spec Kit commands under `.opencode/commands/speckit.*` MUST NOT be hand-edited. Use the
  Spec Kit workflow, presets, or project-local overrides instead.

## Governance

This constitution supersedes other project practices when they conflict. Amendments require a pull
request that states the change, updates the version and dates, and passes review. Versioning follows
semantic rules: MAJOR for removing or redefining a principle, MINOR for adding a principle or
section, PATCH for clarifications. Every review MUST check compliance. A violation MUST be fixed or
explicitly removed before merge. Runtime guidance lives in `specs/` and this file.

**Version**: 2.0.0 | **Ratified**: 2026-12-18 | **Last Amended**: 2026-12-18
