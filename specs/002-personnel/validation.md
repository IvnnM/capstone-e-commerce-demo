# Validation & Traceability: Personnel Workspace Demo

**Feature**: `002-personnel` | **Validated**: 2026-12-19 | **Branch**: `002-personnel`

This file records the T041–T044 sweeps, the quality-gate results, and the evidence
mapping for every functional requirement (FR-001–FR-050) and success criterion
(SC-001–SC-010) in `spec.md`.

## Quality gates

| Gate | Command | Result |
|------|---------|--------|
| Unit | `npm test` | **134 passed** (11 files: auth, roles, db, products, seed, shop, analytics, geo, route, osrm, route-cache) |
| E2E | `npm run test:e2e` | **87 passed** (1 worker, 2.1m, Edge/Chromium) |
| Build | `npm run build` | **Passed** (`tsc --noEmit && vite build`, 140 modules) |

All three gates were run after the final source/test changes.

## Quickstart reconciliation (single demo account)

The login slice seeds exactly one demo account (`customer@demo.example` / `demo`); there is
no `personnel@demo.example` login. Personnel mode is an active role on the same account
selected with `RoleSwitch` (`data-testid="role-switch"`). The personnel header therefore
reads `Welcome, Demo Customer!` and the sidebar profile reads
`Demo Customer` / `Personnel · customer@demo.example`. `quickstart.md` and `spec.md`
(FR-046, Initial Demo Data) were updated to match. `tests/e2e/login.spec.ts` and
`tests/unit/roles.test.ts` enforce the single-account behavior.

The quickstart manual scenarios are automated one-to-one in the e2e suites listed below
with the same IDs, counts, amounts, and error strings, and the five primary screens were
also captured and inspected visually during the T043 design audit.

## T041 — Accessibility sweep

Covered by `tests/e2e/polish-pages.spec.ts` (accessibility describe block) plus existing
specs:

- **Product form dialog**: `role="dialog"`/`aria-modal`, focuses on open, traps
  Tab/Shift+Tab, Escape closes and restores focus to the opener; every invalid field gets
  `aria-invalid="true"` + `aria-describedby` pointing at a `role="alert"` message; the
  image radio group links to its error.
- **Transaction tabs**: `role="tablist"` with roving `tabindex` (0 / -1), ArrowLeft,
  ArrowRight, Home, End, `aria-selected`, `aria-controls`, labelled `tabpanel`, and
  `?tab=` sync. Decline/Delivered dialogs are modal, focus-managed, Escape closes and
  restores focus.
- **Route planner**: checkboxes operable with Space, Optimize disabled with hint
  (`role="status"`) when none selected, Keyboard Enter optimizes, Leaflet zoom controls
  are labelled buttons, map markers are focusable (`role="button"`, `tabindex="0"`);
  Enter/Space on a stop marker opens its popup and focuses the first popup control,
  Escape closes it.
- **Checkout**: map zoom is keyboard operable; missing phone/address focuses phone, sets
  `aria-invalid` + `aria-describedby="checkout-error"` on phone and address, and clears
  once resolved; keyboard-only checkout with default pin covered by
  `tests/e2e/checkout-pin.spec.ts`.
- **Dashboard**: all three canvases have `role="img"` + descriptive `aria-label`; the
  monthly, province, and top-product text summaries are labelled lists; the low-stock
  table has an accessible name; sidebar nav is labelled (`Personnel modules`,
  `Personnel navigation`); the revenue-map section is labelled (`Revenue map`).
- **Focus visibility**: `:focus-visible` outlines added globally for Leaflet controls,
  markers, and interactive paths (`src/index.css`), and in product, transaction, and
  checkout styles for fields, radios, buttons, tabs, and search.
- **Fixes made during the sweep**: Leaflet stop-marker keyboard activation and popup
  autopan (`RouteMap.tsx` `StopMarker`, `<Popup autoPan autoPanPadding={[24, 24]}>`) so
  keyboard-opened popups scroll into view and their `Mark Delivered` button is clickable;
  required-detail validation associations in `CheckoutPage.tsx`; focus-visible styles.

## T042 — Resilience & migration sweep

Covered by `tests/e2e/polish-pages.spec.ts` (resilience describe block) plus unit tests:

- **Legacy products**: stored records missing `restockThreshold` normalize to `5`;
  malformed records are discarded and never rendered
  (`tests/unit/products.test.ts`, `polish-pages.spec.ts`).
- **Legacy/partial orders**: missing city or coordinates render `No map pin`; partial
  invalid locations are stripped; excluded from routable To Ship stops
  (`tests/unit/shop.test.ts`, `transactions.spec.ts`, `route.spec.ts`,
  `polish-pages.spec.ts`).
- **Malformed storage**: malformed product/order records discarded on read
  (`db.test`, `shop.test`, `products.test`, `polish-pages.spec.ts`).
- **Targeted storage failures** (only the named key's `setItem` throws):
  - Product save rolls back and keeps the dialog open; product delete rolls back when
    cart pruning fails; clear error banner (`role="alert"`).
  - Checkout order write failure rolls back products, orders, and cart byte-for-byte;
    retry succeeds with `ORD-0013`.
  - Transaction status write failure keeps order status and stock unchanged; a stale
    decline rejected against refreshed storage shows the transition error and refreshes
    the list.
- **Stale transitions**: shop unit tests reject stale status transitions and roll back
  order/stock writes; route e2e stale transition recovery passes.
- **Logout reset from every `/dashboard/*` route**: `/dashboard`,
  `/dashboard/products`, `/dashboard/transactions`, `/dashboard/route` each restore
  exactly 12 products (`dry-acid-5kg` stock 20) and 12 orders, clear
  `cec:v1:demo-record` / `cec:v1:draft:product-form` (drafts), and preserve unrelated
  keys (`other-app-key`, `pgd:v1:projects`).

## T043 — Design fidelity & offline audit

- **Reference comparison**: personnel shell follows `..\CAPSTONE` palette/typography —
  header `#003366`, sidebar `#023a4a`, accent/active `#2d8d79`, body `#eff2f1`, Inter
  stack with system fallback; sidebar profile card, active role select, logout button,
  and module links mirror `includes/personnel/header.php` / `sidebar.php` /
  `assets/css/personnel.css`. Dashboard cards/charts/map, flat product table and modal
  form, transaction tabs and order cards, route planner list/map/summary, and the
  customer checkout chrome were adapted from the matching CAPSTONE modules.
- **Visual audit captures**: all five primary screens were captured at 1440×1000 and at
  1024×900 (metrics also at 1280×900). Document `scrollWidth` equals `clientWidth` at
  1440, 1280, and 1024 on `/dashboard`, `/dashboard/products`,
  `/dashboard/transactions`, `/dashboard/route`, and `/#/checkout` — no page-level
  horizontal overflow. The products table scrolls inside its own wrapper at 1024.
- **Offline / external request audit**: with every non-local request aborted across
  personnel dashboard, products, transactions, route, and customer checkout:
  - 228 bundled municipality polygons rendered on dashboard and checkout maps;
  - 12 product images loaded from local `/assets/images/products/...`;
  - 4 route stop markers, polyline, and summary rendered;
  - 31 external requests attempted, all optional OpenStreetMap tile images, all
    blocked silently; **0 page errors**.
- **Source audit**: `rg "https?://"` over `src`, `public`, `index.html` matches only
  `src/components/maps/tiles.tsx` (optional OSM tile URL template and the map
  attribution link). Chart.js, Leaflet/Leaflet CSS, Bootstrap/Bootstrap Icons, product
  images, and the five normalized GeoJSON files (Batangas 47, Cavite 28, Laguna 33,
  Quezon 97, Rizal 23 = 228 features) are bundled locally; each province GeoJSON is a
  lazy-loaded chunk in the production build.

## T044 — Requirement traceability

### Functional requirements

| FR | Evidence |
|----|----------|
| FR-001 | `dashboard.spec.ts` seeded stat cards (12 / ₱14,210 / 3 / 4 / 3) + guard; `analytics.test.ts` cards excluding Declined |
| FR-002 | `dashboard.spec.ts` stat cards link to `/dashboard/transactions?tab=pending\|to-ship\|delivered`; non-link cards have no anchor |
| FR-003 | `analytics.test.ts` 12 trailing month buckets, cross-year window, empty data; `dashboard.spec.ts` sales-trend 12 summary rows + canvas label; `polish-pages.spec.ts` chart accessibility |
| FR-004 | `analytics.test.ts` five-province revenue with shares and zero revenue; `dashboard.spec.ts` province summary rows |
| FR-005 | `analytics.test.ts` top five ranking; `dashboard.spec.ts` top-product rows (Dicalite, Dadi De Powder, Fuji Chlon 70%, Neo-Chlor, Dry Acid 5kg) |
| FR-006 | `analytics.test.ts` low-stock aggregation/empty; `dashboard.spec.ts` low-stock table Filter Parts 0/5, Vacuum Head 3/5, Leaf Scoop 4/5; `polish-pages.spec.ts` labelled table; `products.spec.ts` updates reflected |
| FR-007 | `dashboard.spec.ts` renders map offline with 228 polygons, legend, hover/click popups for colored and neutral cities; `ProvinceChoroplethMap.tsx` |
| FR-008 | `dashboard.spec.ts` offline polygon test with external requests blocked; T043 audit above |
| FR-009 | `design.spec.ts` "dashboard uses the real personnel page palette and layout"; T043 visual audit |
| FR-010 | `products.spec.ts` guard + 12 seeded rows with image/name/price/stock/threshold/status; `products.test.ts` seeded products/status derivation |
| FR-011 | `products.spec.ts` search + status filter combinations and empty message without reload |
| FR-012 | `products.spec.ts` creates product with preset image visible in list and shop; `products.test.ts` unique kebab-case IDs |
| FR-013 | `products.spec.ts` prefills edit, cancels with no change, saves updates; `products.test.ts` updates every field preserving ID |
| FR-014 | `products.spec.ts` delete confirm/cancel, prunes cart, keeps order snapshots; `products.test.ts` delete + cart pruning |
| FR-015 | `products.spec.ts` empty/negative/non-integer/missing image validation creates nothing; `polish-pages.spec.ts` field error associations; `products.test.ts` invalid create input |
| FR-016 | `products.spec.ts` create/edit visible in shop and dashboard low-stock table |
| FR-017 | `products.spec.ts` out-of-stock Filter Parts cannot be added from shop; `products.test.ts` Out of stock status |
| FR-018 | `products.test.ts` rollback product+cart on storage failure; `polish-pages.spec.ts` targeted save/delete failures show `role="alert"` errors |
| FR-019 | Flat catalog with no category field or UI (`Product` type, `products.spec.ts` row/filter structure, `data-model.md`) |
| FR-020 | `transactions.spec.ts` guard, four tabs with live counts 3/4/3/2, Pending default, deep links; `polish-pages.spec.ts` roving tabs |
| FR-021 | `transactions.spec.ts` full Pending order details (ID, date, customer, email, phone, address, city/province, items, subtotal, fee, total, payment, note, status) |
| FR-022 | `transactions.spec.ts` Pending offers To Ship/Decline; decline and deliver require confirmation; To Ship offers Delivered; `polish-pages.spec.ts` modal focus/escape |
| FR-023 | `orders.spec.ts` Pending → To Ship → Delivered reflected on customer My Orders; `transactions.spec.ts` live Demo Customer order reflected after refresh; `route.spec.ts` delivered removal |
| FR-024 | `transactions.spec.ts` decline restores stock exactly once, cancel changes nothing, Delivered/Declined cards have no actions; `shop.test.ts` decline once |
| FR-025 | `transactions.spec.ts` search by ID/name/email scoped to active tab, resets per tab, empty state; counts stay global |
| FR-026 | `transactions.spec.ts` legacy order shows `No map pin`; `route.spec.ts` excludes legacy no-pin To Ship order and shows empty state; `shop.test.ts` |
| FR-027 | `polish-pages.spec.ts` transaction storage failure keeps order/stock unchanged, stale decline rejected; `shop.test.ts` rollback on status/stock write failure |
| FR-028 | `route.spec.ts` guard; four seeded To Ship stops checked by default with `4 of 4 stops selected`; `shop.test.ts` routable list filters |
| FR-029 | `route.spec.ts` Optimize disabled at zero stops with hint, optimizes selected stops and recomputes; `route.test.ts` nearest-neighbor, store start/end, single stop; `polish-pages.spec.ts` keyboard |
| FR-030 | `route.test.ts` haversine, 21-node Dijkstra graph, nearest-neighbor order, 35 km/h minutes, deterministic random route comparison, minutes saved ≥ 0; `route.spec.ts` summary cards and stop order |
| FR-031 | `route.spec.ts` store + numbered stop markers in visit order, polyline, fit bounds, popup with order/customer/address/city/total and Mark Delivered; `polish-pages.spec.ts` keyboard-opened popup |
| FR-032 | `route.spec.ts` Mark Delivered confirm/cancel, order becomes Delivered, stop removed and route recalculated; `orders.spec.ts` customer sees Delivered |
| FR-033 | `route.spec.ts` empty state after delivering every routable stop and with only no-pin To Ship orders; link to `/dashboard/transactions` |
| FR-034 | `route.test.ts` single/multi-stop plans start and end at store `13.9653472,121.0304496`; `route.spec.ts` intercepts geolocation and asserts zero `getCurrentPosition`/`watchPosition` calls |
| FR-035 | `route.spec.ts` offline test blocks external requests and verifies polygons, markers, polyline, summary; T043 audit |
| FR-036 | `route.spec.ts` 12-stop optimize drawn under 1 s with summary; `route.test.ts` 12-stop plan under 1 s |
| FR-037 | `checkout-pin.spec.ts` required City select with no selection, five `<optgroup>`s / 20 cities, blocks submission with city error; `checkout-pin.spec.ts` map present |
| FR-038 | `checkout-pin.spec.ts` city choice recenters map (zoom 11) and drops center pin; changing city moves pin; summary shows city/province/coords |
| FR-039 | `checkout-pin.spec.ts` map click moves pin and syncs dropdown via point-in-polygon; dragging pin to another service city updates dropdown; `geo.test.ts` |
| FR-040 | `checkout-pin.spec.ts` clicks/drags outside five provinces or to non-service Region IV-A municipality show field-associated error and create no order; `polish-pages.spec.ts` checkout error rollback |
| FR-041 | `shop.spec.ts`/`polish-pages.spec.ts` phone and address required; `checkout-pin.spec.ts` flat ₱50 delivery fee and total = subtotal + 50; `shop.test.ts` |
| FR-042 | `checkout-pin.spec.ts` placed order stores city/province/lat/lng, visible in confirmation + Transactions + Route; `shop.test.ts` `placeOrder` location persistence |
| FR-043 | `checkout-pin.spec.ts` offline bundled polygons + pin with external requests blocked; T043 audit |
| FR-044 | `checkout-pin.spec.ts` keyboard-only city selection, phone/address fill, default center pin, successful order without interacting with map |
| FR-045 | `polish-pages.spec.ts` labeled controls/focus states/map zoom keyboard for route, checkout, dashboard, products dialog, transaction tabs; `checkout-pin.spec.ts` city error linked via `aria-describedby`; `polish-pages.spec.ts` checkout detail error association |
| FR-046 | `seed.test.ts` 12 products + 12 historical orders (3 Pending / 4 To Ship / 3 Delivered / 2 Declined, 5 provinces, trailing months); `login.spec.ts` / `roles.test.ts` single demo account; spec reconciled |
| FR-047 | `login.spec.ts` logout reset from shop/dashboard wipes keys, restores seeds, preserves unrelated keys; `polish-pages.spec.ts` from every `/dashboard/*` route; `db.test.ts`/`seed.test.ts` reseed |
| FR-048 | `products.test.ts` threshold→5 and malformed discard; `shop.test.ts` legacy order no-pin/partial strip/malformed discard; `polish-pages.spec.ts` e2e legacy normalization + discard |
| FR-049 | `db.test.ts` `cec:v1:` namespace, clearAllData, drafts, drafts rollback; T043 source/offline audit confirms browser-only storage and no remote assets required |
| FR-050 | Full regression suites `login.spec.ts`, `shop.spec.ts`, `orders.spec.ts`, `header.spec.ts`, `polish.spec.ts`, `design.spec.ts`, auth/roles/db unit tests all green; guards in `dashboard.spec.ts`, `products.spec.ts`, `transactions.spec.ts`, `route.spec.ts` redirect Customer/guest |

### Success criteria

| SC | Evidence |
|----|----------|
| SC-001 | `products.spec.ts` create-and-see-in-shop test completes in ~1.7 s (well under 60 s); one test flow from opening Products to shop visibility |
| SC-002 | `analytics.test.ts` recomputes cards/charts from stored orders; `dashboard.spec.ts` asserts card values, 12 trend rows, province amounts, top 5, low stock against seeded storage; login persistence tests cover refresh |
| SC-003 | Offline map tests in `dashboard.spec.ts` (~1.6 s full test), `route.spec.ts` (~2.5 s full test incl. optimize), `checkout-pin.spec.ts` (~2.2 s full test incl. login/cart) with external requests blocked; T043 audit 31 blocked tile requests, 0 errors |
| SC-004 | `route.spec.ts` optimizes 12 stops in <1 s and 4 seeded stops with optimal time, random time, and minutes saved; `route.test.ts` 12-stop plan <1 s |
| SC-005 | `route.spec.ts` lists all 4 To Ship orders with pins, excludes legacy no-pin order, 12-stop test uses all routable stops; `shop.test.ts` routable filter |
| SC-006 | `checkout-pin.spec.ts` keyboard checkout test ~2.7 s; outside/non-service pin tests assert error and unchanged order count before any order is created |
| SC-007 | `orders.spec.ts` status moves visible on customer My Orders after refresh; `transactions.spec.ts` live Demo Customer order status after refresh; `route.spec.ts` delivered status |
| SC-008 | Gate table above: `npm test` 106/106, `npm run test:e2e` 87/87, `npm run build` passed; existing suites login/shop/orders/header/polish/design green |
| SC-009 | `design.spec.ts` palette/layout checks + local branding assets; T043 screenshots at 1440/1280/1024 inspected with zero page horizontal overflow and CAPSTONE palette/typography |
| SC-010 | `polish-pages.spec.ts` logout reset from every `/dashboard/*` route asserts exactly 12 products, 12 orders, cleared drafts/demo record, unrelated keys kept; `login.spec.ts` reset from `/shop`; `seed.test.ts`/`db.test.ts` |
