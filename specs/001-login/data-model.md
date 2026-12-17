# Phase 1 Data Model: Demo Login & Role Access

**Feature**: `001-login` | **Date**: 2026-12-18

All data lives in browser `localStorage` under the `cec:v1:` prefix (no backend). Keys are owned
by this demo exclusively; unrelated origin keys are never read or modified.

## Entities

### Demo Account (static seed, not stored)

Seeded in code (`src/auth/roles.ts`); listed on `/login` and restored implicitly on every logout
reset (no editable state exists in this slice).

| Field | Type | Notes |
|-------|------|-------|
| name | string | `Demo Customer` or `Demo Personnel` |
| email | string | `customer@demo.example` or `personnel@demo.example` |
| password | string | `demo` for both (demo-only, visible in client) |
| role | `Customer` \| `Personnel` | fixed per account |

Rules:
- Exactly two accounts; no registration, recovery, or additional accounts.
- Email comparison: trim whitespace, lowercase, exact match. Password comparison: exact.
- Selected role MUST equal the account's role, otherwise authentication fails with the generic
  error (no distinction between unknown email, wrong password, wrong role).

### Session

Stored as JSON at `cec:v1:session`.

| Field | Type | Validation on read |
|-------|------|--------------------|
| email | string | non-empty string, matches a known demo account email |
| name | string | non-empty string |
| role | `Customer` \| `Personnel` | must be one of the two known roles |
| loggedInAt | string (ISO-8601) | parseable date (`Date.parse` not NaN) |

Rules:
- Created only after a successful `authenticate(email, password, role)`.
- Persists across refreshes/restarts with **no expiry timer**; removed only by confirmed logout
  reset or external storage clearing.
- Any malformed, partial, or unknown-role value → `getSession()` removes the key and returns
  `null` (treated as signed out); never crashes.
- If `localStorage.setItem` throws while saving → sign-in fails with the storage error message
  and no in-memory session is kept.
- Role switch replaces `role` only; `email`, `name`, `loggedInAt` are preserved.

### Draft (namespace reserved; no forms in this slice)

Stored at `cec:v1:draft:<key>`, helpers in `src/data/drafts.ts`. Wiped by logout reset together
with all other `cec:v1:` keys. No draft writers exist yet.

### Initial Demo Data

Defined in `src/data/seed.ts`. `reseedInitialData()` is the single extension point invoked by
logout reset; because this slice stores no seeded records locally (the only seed is the static
demo accounts), it currently clears nothing/writes nothing. Later specs add seeded collection
keys here (e.g. `cec:v1:products`) and this function restores them; the logout reset flow does
not change.

## State Transitions

### Auth / session lifecycle

```text
[guest] --sign in (valid account + matching role)--> [signed in: role]
   ^                                                    |
   |                                                    | role switch
   |                                                    v
   |                                  [signed in: other role, on other screen]
   |                                                    |
   +------ logout reset (confirm dialog) --------------+
   |          (clear all cec:v1: keys, reseed,
   |           session cleared, redirect /login)
   |
   +------ stored session corrupt/missing --> stays guest (key removed)
   +------ "Keep data" / dismiss dialog --> stays signed in, no change
```

### Route guard decisions

| Current state | Requests | Outcome |
|---------------|----------|---------|
| guest | `/` | Landing page |
| guest | `/login` | Login page |
| guest | `/shop`, `/dashboard` | Redirect `/login` |
| guest | unknown | NotFound (link to `/`) |
| signed in (Customer) | `/`, `/login` | Redirect `/shop` |
| signed in (Customer) | `/shop` | Shop placeholder |
| signed in (Customer) | `/dashboard` | Redirect `/shop` |
| signed in (Personnel) | `/`, `/login` | Redirect `/dashboard` |
| signed in (Personnel) | `/dashboard` | Dashboard placeholder |
| signed in (Personnel) | `/shop` | Redirect `/dashboard` |
| signed in (any role) | unknown | NotFound (link to role home) |

## Storage Layout

| Key | Value | Owner |
|-----|-------|-------|
| `cec:v1:session` | JSON session object | `src/data/db.ts` |
| `cec:v1:draft:<key>` | unsaved form drafts (future use) | `src/data/drafts.ts` |
| `cec:v1:<collection>` | future seeded/user collections | future specs (`seed.ts`) |
| anything else | untouched by the demo | other apps |

`clearAllData()` iterates `localStorage` keys, removes only those starting with `cec:v1:`
(best-effort per key, swallowing storage exceptions so logout always completes).
