# Quickstart Validation Guide: Personnel Workspace & Route Optimization Demo

**Feature**: `002-personnel` | **Date**: 2026-12-19

## Prerequisites

- Node.js 20+ and npm
- Windows with Microsoft Edge installed (Playwright config uses the `msedge` channel)
- Reference project available (read-only, not required at runtime):
  `..\CAPSTONE` for design/asset comparison

## Setup

```powershell
cd "C:\Users\Ivan Medrano\OneDrive\Documents\Projects\capstone-e-commerce-demo"
npm install
npx playwright install msedge   # only if Edge channel is not already available
```

New dependencies in `package.json`: `leaflet@^1.9`, `react-leaflet@^5`, `chart.js@^4`;
dev: `@types/leaflet`. No `leaflet-routing-machine`, no `react-chartjs-2`. Route optimization
calls public OSRM directly with no key; failures use cache or offline fallback.

## Run the app

```powershell
npm run dev
# open http://127.0.0.1:5173
```

Sign in at `/#/login` with the single demo account:
- **Account**: `customer@demo.example` / `demo` (signs in as Customer on `/#/shop`).
- **Personnel**: after sign-in, choose `Personnel` in the **Active role** select
  (`data-testid="role-switch"`) on the sidebar/header. The same account identity
  (`Demo Customer`) is kept and the app routes to `/#/dashboard`. There is no separate
  `personnel@demo.example` login; staff/unknown emails are rejected by the login slice.

## Automated verification

```powershell
npm test          # Vitest unit suite (data, products, seed, analytics, geo, route, auth)
npm run test:e2e  # Playwright e2e (dashboard, products, transactions, route, checkout-pin + existing)
npm run build     # tsc --noEmit && vite build
```

All three MUST pass (constitution merge gate). E2E map specs block external requests so map
polygons, markers, popups, and polylines are proven to render without network tiles.

## Manual validation scenarios

### US1 — Personnel dashboard overview

1. Sign in with the demo account, switch **Active role** to `Personnel`, and land on
   `/#/dashboard`. Header shows `Welcome, Demo Customer!` and today's long date; the sidebar
   profile shows `Demo Customer` / `Personnel · customer@demo.example`; sidebar has Dashboard
   (active), Products, Transactions, Route Optimization.
2. Stat cards: Total Transactions `12`, Total Revenue `₱14,210`, Pending Orders `3`, To Ship `4`,
   Delivered `3`.
3. Charts: sales trend lists 12 monthly buckets; revenue-by-province lists Batangas `₱2,960`,
   Cavite `₱3,920`, Laguna `₱3,090`, Quezon `₱2,910`, Rizal `₱1,330`; top 5 products start with
   Dicalite (4 units) and Dadi De Powder (4 units); low-stock table lists Vacuum Head (3 of 5),
   Leaf Scoop (4 of 5), Filter Parts (0 of 5).
4. Click Pending Orders → `/dashboard/transactions?tab=pending` opens with the Pending tab
   active; Back returns to `/dashboard`. Repeat for To Ship and Delivered.
5. Revenue map: five province boundary sets visible; legend lists the five provinces; click a
   colored city polygon (e.g. Calamba City) → popup shows city, province, order count, revenue,
   top product; click a neutral polygon → popup shows 0 orders / ₱0 / `—`.
6. Offline check: in DevTools block external requests (or use Network Offline after load with
   tiles disabled). Reload via the local dev server with tile requests blocked (`page.route` in
   e2e). Map polygons and interactions still work; no error dialog for failed tiles.
7. Place a new order as Customer, switch to Personnel, reload dashboard: counts, charts, and map
   update from storage.
8. Logout and reset → guest shop; sign back in and switch to `Personnel`: 12 products and
   12 freshly dated orders return.

### US2 — Product and inventory management

1. Open `/#/dashboard/products`. All 12 products render with image, name, price, stock,
   threshold, and status badges (`In stock`, `Low stock`, `Out of stock` for Filter Parts).
2. Search `acid` → Dry Acid 5kg and Dry Acid 25kg remain. Clear search. Filter `Low stock` → Leaf
   Scoop and Vacuum Head remain. Filter `Out of stock` → Filter Parts only. Filter `In stock` →
   the other 9. Filtering to a non-matching search shows the empty message.
3. Click `Add Product`. Submit empty form → field errors for name/price/stock/threshold/image; no
   product added. Enter negative price, non-integer stock/threshold → rejected. Fill valid values
   (`Test Chlorine`, description, price `500`, stock `10`, threshold `5`, pick a preset image)
   → save: row appears; check `/#/shop` shows the new product.
4. Edit `Test Chlorine`: change price to `550` and stock to `4`; save → row shows ₱550, stock 4,
   `Low stock`; shop shows ₱550; dashboard low-stock table includes it; Cancel on a further edit
   leaves values unchanged.
5. Delete `Test Chlorine` → confirm dialog → confirm: row disappears, shop no longer shows it,
   and any cart line is gone. Existing orders keep their item snapshots.
6. Add `Test Chlorine` to a Customer cart, then delete the product as Personnel; return to
   `/#/shop` / `/#/checkout` → no broken line.
7. Set a product stock to `0`: shop shows `Out of stock` and cannot add it to cart.

### US3 — Transaction management

1. Open `/#/dashboard/transactions`. Four tabs show counts Pending 3, To Ship 4, Delivered 3,
   Declined 2; Pending is active. Each card shows ID, date, customer/email/phone/address,
   `City, Province` (or `No map pin`), items, totals, payment, note, status.
2. Search `calamba` / `ORD-0006` / `mark.bautista` under To Ship → ORD-0006 shown; search
   nonsense → empty message. Search resets per tab; counts stay global.
3. On ORD-0010 (Pending) click `To Ship` → status becomes `To Ship`, Pending count 2, To Ship 5;
   card moves out of Pending tab.
4. On ORD-0011 (Pending) click `Decline` → confirm dialog warns stock is restored; confirm →
   status `Declined`, Declined count 3; stock of Neo-Chlor/Muriatic Acid increases by the ordered
   quantities exactly once; customer orders page (for that customer) would show Declined. Repeat
   confirm/cancel on another order to confirm Cancel changes nothing.
5. On ORD-0006 (To Ship) click `Delivered` → confirm → status `Delivered`, counts update;
   Delivered and Declined cards offer no action buttons.
6. Place an order as Demo Customer, switch **Active role** to `Personnel`, move it through
   To Ship → Delivered; switch back to `Customer` and `/#/orders` shows Delivered after refresh.
7. Legacy check (DevTools): inject an order without city/province/lat/lng into
   `cec:v1:orders` → card shows `No map pin`, no crash, excluded from Route Optimization.

### US4 — Route optimization

1. Open `/#/dashboard/route`. Four To Ship routable stops appear (ORD-0006 Calamba City,
   ORD-0007 Lipa City, ORD-0008 Dasmariñas City, ORD-0009 Antipolo City), all checked; count
   `4 of 4 stops selected`.
2. Uncheck all four → Optimize disabled, hint `Select at least one stop to optimize.` Check all
   again.
3. Click `Optimize Route`. Map fits store + stops; store marker plus numbered markers 1–4 in
   visit order; polyline connects store → 1 → 2 → 3 → 4 → store. Summary shows total distance,
   optimal time at 35 km/h, random-route time, and minutes saved (non-negative).
4. Click a numbered marker → popup shows order ID, customer, address, city, total, and
   `Mark Delivered` button.
5. Click `Mark Delivered` → confirm → order becomes Delivered, marker disappears, remaining route
   recalculates; check Transactions counts and Customer orders reflect Delivered.
6. Complete or cancel until no To Ship order with pin remains → route screen shows empty state
   with link to Transactions.
7. Deny geolocation (or run with geolocation blocked) → screen works unchanged; no permission
   prompt.
8. Offline check: block external requests in DevTools/e2e; provinces, markers, polyline, popups
   and summary still render. Optimize with 12 stops (add orders as needed) completes in well
   under 1 second.

### US5 — Delivery pin at checkout

1. As Customer add a product, open `/#/checkout`. City dropdown shows `Select a city` and four
   cities under each of Batangas, Cavite, Laguna, Quezon, Rizal (20 total); no city preselected.
   Map shows the bundled provinces with no pin. Click `Place Order` without a city → error
   `Select a city before placing your order.` and no order created.
2. Choose `Batangas City` → map centers on Batangas City at city zoom with pin at its center;
   summary shows the city, province, and coordinates; error clears.
3. Click elsewhere on the map inside another service city (e.g. Lipa City) → pin moves and City
   dropdown updates to Lipa City. Drag the pin within/into another service city → dropdown
   updates on drop.
4. Drop the pin outside the five provinces (or zoom out and click outside) → inline error
   `Delivery point must be inside the service area (Batangas, Cavite, Laguna, Quezon, or Rizal).`
   and Place Order is blocked. Click inside Region IV-A but outside a service city → service-city
   error and blocked. Reselect a city from the dropdown → pin resets to center and error clears.
5. Fill phone and address, keep default pin, place order → confirmation shows order ID, City and
   Province (`confirmation-city`, `confirmation-province`), delivery fee ₱50 flat, total =
   subtotal + ₱50.
6. Keyboard-only check: reload, use Tab/arrow keys to choose a city, fill phone/address, submit
   without touching the map → order placed.
7. Switch **Active role** to `Personnel`, open Transactions → order card shows `City, Province`;
   open Route Optimization (if moved to To Ship) → new order appears as a routable stop.
8. Offline check: block external requests; bundled polygons and pin still render; tile failures
   ignored.

### Design fidelity spot-check

Compare side by side with `..\CAPSTONE`:
- `includes/personnel/header.php` + `sidebar.php` + `assets/css/personnel.css` vs shared
  personnel shell on all `/dashboard/*` screens (colors `#003366`, `#023a4a`, `#2d8d79`,
  `#eff2f1`, Inter).
- GIS dashboard charts/map vs `/#/dashboard`.
- `modules/inventory_management_system/product/*` vs `/#/dashboard/products`.
- `modules/sales_management_system/transaction/*` vs `/#/dashboard/transactions`.
- `modules/geographic_information_system/route_optimization/route.php` + `route.js` vs
  `/#/dashboard/route`.
- `modules/sales_management_system/transaction/payment/checkout_view.php` + `map_handler.js` vs
  `/#/checkout`.
- Assets all load from local `/assets/...` paths; no network/CDN needed.

## Expected test evidence

- `tests/unit/products.test.ts`: threshold default 5, validation errors, CRUD, unique slug ids,
  cart pruning on delete, storage rollback.
- `tests/unit/seed.test.ts`: 12 products, 12 orders, status counts, province spread, relative
  months, logout reset values.
- `tests/unit/shop.test.ts`: existing order flow + ORD-0013 max-suffix IDs, location persistence,
  legacy no-pin orders, decline restore once, invalid transitions.
- `tests/unit/analytics.test.ts`: exact seeded card/chart/province/top-product/low-stock/city
  numbers; zero-order empty states (test ids/notes via data outputs).
- `tests/unit/geo.test.ts`: point-in-polygon service-city hits, non-service hit, outside-region
  null, province alias normalization.
- `tests/unit/route.test.ts`: haversine, Dijkstra path, nearest-neighbor order, store start/end,
  single stop, 12-stop under 1s, random-vs-optimal time/savings at 35 km/h.
- `tests/e2e/dashboard.spec.ts`: US1 cards, links, chart summaries, map polygon popup, offline
  polygons, low-stock table.
- `tests/e2e/products.spec.ts`: US2 search/filter/create/validate/edit/cancel/delete + shop sync.
- `tests/e2e/transactions.spec.ts`: US3 tabs/counts/search/details/To Ship/Decline stock/
  Delivered confirms/legacy no-pin/isolation.
- `tests/e2e/route.spec.ts`: US4 selection/optimize/map markers/polyline/summary/popup/Mark
  Delivered/empty state/offline/no geolocation.
- `tests/e2e/checkout-pin.spec.ts`: US5 city grouped dropdown, no preselection block, center pin,
  click/drag sync, out-of-area errors, confirmation city/province, flat fee, keyboard-only.
- Existing `login`, `shop`, `orders`, `header`, `polish`, `design` specs updated for seeded
  counts/IDs and new nav, all passing.
- `tests/e2e/polish-pages.spec.ts`: accessibility sweep (dialog focus, tab roving keyboard,
  route/checkout keyboard map controls, chart/label semantics) and resilience sweep
  (targeted storage failures and rollback, legacy/malformed data, logout reset from every
  `/dashboard/*` route).
- FR/SC traceability, T041–T044 audit notes, and gate results: `validation.md`.
