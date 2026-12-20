---

description: "Task list for 002-personnel (Personnel Workspace & Route Optimization Demo)"
---

# Tasks: Personnel Workspace & Route Optimization Demo

**Input**: Design documents from `/specs/002-personnel/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`,
`contracts/ui-contract.md`, `quickstart.md`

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

**Purpose**: Dependencies, bundled assets/geography, and shared type extensions needed by every
story.

- [x] T001 Add runtime deps `leaflet@^1.9`, `react-leaflet@^5`, `chart.js@^4` and dev dep `@types/leaflet` to `package.json` (run `npm install`); do not add `leaflet-routing-machine` or `react-chartjs-2`; confirm `npm run build` still succeeds
- [x] T002 [P] Copy six new real CAPSTONE product images into `public/assets/images/products/`: `dry acid 25kg.png` → `dry-acid-25kg.png`, `dadi de powder.png` → `dadi-de-powder.png`, `leaf scoop.png` → `leaf-scoop.png`, `telescopic handle.png` → `telescopic-handle.png`, `vacuum head.png` → `vacuum-head.png`, `filter.png` → `filter-parts.png` from `..\CAPSTONE\modules\inventory_management_system\product\uploads` (keep the 6 existing images); verify all 12 files listed in `data-model.md` seed products exist
- [x] T003 [P] Generate normalized bundled GeoJSON from `..\CAPSTONE\predictive\geojsonData\*.geojson` into `src/data/geo/batangas.json`, `cavite.json`, `laguna.json`, `quezon.json`, `rizal.json`: keep only `name` (`MUNICIPALI`), `province` (`PROVINCE`), and geometry rounded to 5 decimals; compute representative interior center points for the 20 `ServiceCity` records in `data-model.md` (`ServiceCity.id`, `ServiceCity.name`, `ServiceCity.province`, `ServiceCity.latitude`, `ServiceCity.longitude`, `ServiceCity.geojsonName`) and record them for `src/data/cities.ts`
- [x] T004 [P] Extend `src/types/entities.ts`: add `Product.restockThreshold` (`data-model.md` Product.restockThreshold), add optional `Order.city`, `Order.province`, `Order.latitude`, `Order.longitude` (`data-model.md` Order.city/province/latitude/longitude), and add `ServiceCity`, `Province`, `RouteStop`, `RouteLeg`, `RoutePlan`, `DashboardStats`, chart/province/city analytics types, and product/order input-result unions per `data-model.md` and `contracts/ui-contract.md`

**Checkpoint**: Dependencies installed, 12 product images bundled, 5 normalized GeoJSON files ready, shared types compile.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core data modules and shared personnel shell that every user story depends on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [x] T005 [P] Write failing unit tests in `tests/unit/products.test.ts`: normalize missing `Product.restockThreshold` to 5 (`data-model.md` Product.restockThreshold), discard records with invalid fields, create/update/delete with field validation, unique slug IDs with `-2` suffix on duplicate names (`data-model.md` Product.id), delete prunes `cec:v1:cart`, storage write failure rolls back and returns `storage-error`
- [x] T006 [P] Write failing unit tests in `tests/unit/seed.test.ts`: 12 seeded products with stock/threshold/status values and 12 seeded orders with 3 Pending / 4 To Ship / 3 Delivered / 2 Declined across all 5 provinces and trailing 12-month dates using fixed `now`; `data-model.md` Initial Demo Data; `reseedInitialData()` restores 12 products + 12 fresh orders and empties cart
- [x] T007 [P] Update `tests/unit/shop.test.ts` first (must fail): order IDs use max numeric suffix + 1 → `ORD-0013` after seeds (`data-model.md` Order.id); `placeOrder` persists `Order.city/province/latitude/longitude`; legacy orders without location are kept as No map pin and excluded from routable list (`data-model.md` Order location normalization); decline restores stock exactly once; existing cart/order regressions preserved
- [x] T008 [P] Write failing unit tests in `tests/unit/geo.test.ts`: 20 service cities with 4 per province and aliases (`CITY OF DASMARIAS` → Dasmariñas City, `CITY OF BIAN` → Biñan City, etc. per `data-model.md` ServiceCity.geojsonName), every city center lies inside its own bundled polygon, `findMunicipalityAt` returns service city for a service-city center, non-service municipality for e.g. Bauan, and `null` outside the five provinces (`data-model.md` Bundled geography)
- [x] T009 [P] Write failing unit tests in `tests/unit/analytics.test.ts`: seeded cards 12 / ₱14,210 / 3 / 4 / 3; 12-month sales buckets exclude Declined; province revenues Batangas 2960, Cavite 3920, Laguna 3090, Quezon 2910, Rizal 1330; top 5 units/revenue order; low-stock rows Vacuum Head 3/5, Leaf Scoop 4/5, Filter Parts 0/5; city revenue + top product aggregation; zero-order empty results (`data-model.md` Dashboard analytics)
- [x] T010 [P] Write failing unit tests in `tests/unit/route.test.ts`: `haversineKm` sanity, Dijkstra shortest path over the store + 20-city graph, nearest-neighbor visit order starts/ends at store `13.9653472,121.0304496` (`data-model.md` RoutePlan), single stop = store→stop→store, 12-stop plan computes in under 1s, 35 km/h minutes, deterministic random-route time, `minutesSaved >= 0` (`data-model.md` RoutePlan fields and algorithm contract)
- [x] T011 Implement `src/data/products.ts` per `data-model.md` Product and `contracts/ui-contract.md`: strict read normalization/validation for `Product.id`, `Product.name`, `Product.description`, `Product.price`, `Product.stock`, `Product.restockThreshold`, `Product.image`, derived status (Out of stock / Low stock / In stock), `getProducts`, `createProduct`, `updateProduct`, `deleteProduct` with slug ID generation and rollback-safe cart pruning
- [x] T012 Update `src/data/seed.ts` per `data-model.md` Initial Demo Data: 12 products (`Product.id`, `Product.name`, `Product.price`, `Product.stock`, `Product.restockThreshold`, `Product.image` + statuses), `buildSeedOrders(now)` generating the 12 orders (`Order.id`, `Order.status`, `Order.createdAt`, `Order.city`, `Order.province`, `Order.latitude`, `Order.longitude`, `Order.deliveryFee`, phone, address, note, payment), `INITIAL_SEED`/`ensureSeedData`/`reseedInitialData` writing products and orders and leaving existing collections intact on reload
- [x] T013 Update `src/data/shop.ts` per `data-model.md` Order and `contracts/ui-contract.md` storage contract: legacy-tolerant order validation (`Order.city`, `Order.province`, `Order.latitude`, `Order.longitude` optional/invalid → no map pin), `hasMapPin(order)`, `getRoutableToShipOrders()` (or equivalent), max-suffix `Order.id` generation, `placeOrder` location input + persistence, existing decline/status rollback preserved
- [x] T014 Implement `src/data/cities.ts` + `src/data/geo.ts` per `data-model.md` ServiceCity and Bundled geography: `PROVINCES`, 20 `SERVICE_CITIES` with interior centers and GeoJSON aliases, `citiesByProvince`, `CITY_BY_ID`, `findServiceCityByGeojson`, lazy dynamic GeoJSON province loaders, `pointInPolygon`, `findMunicipalityAt`
- [x] T015 Implement `src/data/analytics.ts` per `data-model.md` Dashboard analytics: stats, 12-month trend, province revenue shares, top 5 products, low-stock list, city revenue/order/top-product map data, empty-data handling
- [x] T016 Implement `src/data/route.ts` per `data-model.md` RoutePlan and research R6: haversine, store+city weighted graph, `dijkstra`, nearest-neighbor visit order, deterministic random-route comparison, time at 35 km/h, `buildRoutePlan(stops)` returning distance/legs/minutes/savings
- [x] T017 Extract shared personnel shell `src/components/personnel/PersonnelShell.tsx` + its CSS (move/extend existing `.dashboard-page`/`.personnel-*` styles; keep existing class names and colors) with header, profile, RoleSwitch, Logout dialog handling, and NavLink sidebar items (Dashboard, Products, Transactions, Route Optimization) per `contracts/ui-contract.md` Personnel Shell; adapt `src/features/dashboard/DashboardPage.tsx` to render it temporarily
- [x] T018 Run `npm test`; confirm all foundational unit tests (products, seed, shop, geo, analytics, route + existing auth/db/roles) pass and fix any issues before story phases

**Checkpoint**: All pure data/logic modules and the personnel shell are tested and green.

---

## Phase 3: User Story 1 - Personnel dashboard overview (Priority: P1) 🎯 MVP

**Goal**: `/dashboard` shows five stat cards, Chart.js charts, low-stock table, and offline-capable Leaflet revenue map from real stored orders/products.

**Independent Test**: Sign in as Personnel with seeded data; verify cards 12 / ₱14,210 / 3 / 4 / 3, chart summaries, low-stock table, map polygons/popup, card links to transaction tabs, and offline map rendering with external tile requests blocked.

- [x] T019 [US1] Write failing e2e tests in `tests/e2e/dashboard.spec.ts` per `contracts/ui-contract.md` US1: personnel-only guard redirects; five stat cards and values; cards link to `/dashboard/transactions?tab=pending|to-ship|delivered`; sales-trend 12 rows, province-revenue 5 rows with amounts, top-products rows, low-stock rows 3/5, 4/5, 0/5; map polygons visible with external tile requests aborted, click a city polygon (e.g. Calamba City) → popup city/province/orders/revenue/top product, neutral city popup shows 0/₱0/—; no console/page errors
- [x] T020 [P] [US1] Implement `src/components/charts/ChartCanvas.tsx` (Chart.js 4 tree-shaken registration, create/destroy/update lifecycle, canvas role/aria-label) and `src/features/dashboard/DashboardCharts.tsx` with sales-trend line, province-revenue doughnut, top-products bar using only the accessible text summary rows + empty-state test ids from `contracts/ui-contract.md` US1
- [x] T021 [P] [US1] Implement shared `src/components/maps/tiles.ts` (optional OSM tile layer that fails silently) and lazy `src/components/maps/ProvinceChoroplethMap.tsx` (loads normalized GeoJSON, colors all 228 municipality polygons by city revenue with neutral zero fill, legend, hover highlight, popups with required test ids, path `data-testid="city-polygon-<slug>"`, fits Region IV-A bounds, no required network)
- [x] T022 [US1] Implement `src/features/dashboard/DashboardPage.tsx` + `dashboard.css` per `contracts/ui-contract.md` US1 and CAPSTONE personnel dashboard styling: shell, stat cards/links, lazy `DashboardCharts`, lazy `ProvinceChoroplethMap` (Suspense fallback), low-stock table with empty state; remove the old inline order queue UI from the dashboard
- [x] T023 [US1] Ensure `/dashboard` route renders the new page inside `RequireRole role="Personnel"` in `src/app/App.tsx`; run dashboard e2e + unit tests and confirm US1 scenarios pass

**Checkpoint**: US1 fully functional (MVP) — dashboard works independently with seeded data.

---

## Phase 4: User Story 2 - Product and inventory management (Priority: P1)

**Goal**: `/dashboard/products` lists products with search/status filter and supports validated create, edit, cancel, delete with 12 bundled image presets, syncing to the customer shop/cart/dashboard.

**Independent Test**: Create a product with a preset image → appears in shop; edit price/stock → shop/dashboard reflect; delete with confirm → removed from shop and cart; invalid fields rejected.

- [x] T024 [US2] Write failing e2e tests in `tests/e2e/products.spec.ts` per `contracts/ui-contract.md` US2: guard; 12 seeded rows with statuses (Filter Parts Out of stock, Leaf Scoop/Vacuum Head Low stock); search + status filter combinations and empty state; add-product validation errors (empty name, negative price, non-integer stock/threshold, no image) create nothing; create valid product appears in list and `/#/shop`; edit price/stock/threshold updates list + shop + dashboard low-stock table; cancel edit changes nothing; delete confirm/cancel removes from list/shop and prunes cart; stock 0 shop cannot add to cart
- [x] T025 [US2] Add guarded route `/dashboard/products` in `src/app/App.tsx` and implement `src/features/products/ProductsPage.tsx` + `products.css` per `contracts/ui-contract.md` US2: PersonnelShell, search/filter, rows with images/price/stock/threshold/status badges, add/edit `Modal` form with field-associated errors, 12 preset image radio cards (bundled images), save/cancel, delete confirmation modal, error banner, empty filter message
- [x] T026 [US2] Verify/adapt `src/features/shop/ShopPage.tsx` (and checkout/cart rendering) for the new `Product.restockThreshold` and product CRUD effects: out-of-stock cards show `Out of stock` and cannot be added, deleted products never leave broken cart lines, created/edited products appear on next render
- [x] T027 [US2] Run products e2e + unit tests and confirm US2 scenarios pass without regressing customer shop/cart behavior

**Checkpoint**: US2 functional; catalog CRUD syncs with shop and dashboard.

---

## Phase 5: User Story 3 - Transaction management (Priority: P1)

**Goal**: `/dashboard/transactions` provides Pending / To Ship / Delivered / Declined tabs with live counts, full order details/search, and confirmed status transitions including decline stock restore once.

**Independent Test**: Place/seed orders, switch tabs, search, move Pending → To Ship → Delivered with confirm, Decline a Pending order with confirm and verify stock restore once; customer `/orders` reflects statuses.

- [x] T028 [US3] Write failing e2e tests in `tests/e2e/transactions.spec.ts` per `contracts/ui-contract.md` US3: guard; four tabs with counts 3/4/3/2, Pending default, `?tab=to-ship` deep link and tab clicks update query; Pending card details incl. `City, Province`, items/totals/payment/status; search by ID/name/email within active tab and empty state; To Ship moves ORD-0010 (counts update); Decline ORD-0011 via confirm/cancel (stock increases exactly once on confirm; cancel no change); Delivered ORD-0006 via confirm → Delivered with no action buttons; legacy order injected without location shows `No map pin`; Demo Customer live order status reflected on `/#/orders` after refresh
- [x] T029 [US3] Add guarded route `/dashboard/transactions` in `src/app/App.tsx` and implement `src/features/transactions/TransactionsPage.tsx` + `transactions.css` per `contracts/ui-contract.md` US3: PersonnelShell, tabs synced with `?tab=` (`role="tab"`, `aria-selected`, counts across all orders), search input, order cards with all `order-*` test ids and `No map pin`, To Ship action, Decline/Delivered confirmation modals (`cancel-order-action`, `confirm-decline-order`, `confirm-deliver-order`), error banner + refresh from storage
- [x] T030 [US3] Update existing e2e specs and helpers affected by the moved queue/seeded data: `tests/e2e/orders.spec.ts` (replace dashboard queue test ids with `/dashboard/transactions`, seeded counts, Demo Customer order IDs starting `ORD-0013`, checkout city selection once US5 lands is handled in T041; keep transactions-compatible assertions), `tests/e2e/design.spec.ts`, `tests/e2e/polish.spec.ts`, `tests/e2e/header.spec.ts` as needed for sidebar/nav changes
- [x] T031 [US3] Run transactions e2e + unit tests and confirm status transitions, stock restore, and deep links pass

**Checkpoint**: US3 functional; dashboard links open correct tabs and customer orders stay in sync.

---

## Phase 6: User Story 4 - Route optimization with an interactive map (Priority: P2)

**Goal**: `/dashboard/route` lists To Ship orders with pins, selects stops, computes nearest-neighbor route from/to the store via Dijkstra distances, draws numbered markers + polyline, compares optimal vs random time at 35 km/h, and supports Mark Delivered from map popups.

**Independent Test**: With seeded To Ship orders, open Route Optimization, verify 4 selected stops and optimized summary/map, uncheck all → disabled + hint, Mark Delivered a stop → order becomes Delivered and route recalculates; offline and no geolocation still work.

- [x] T032 [US4] Write failing e2e tests in `tests/e2e/route.spec.ts` per `contracts/ui-contract.md` US4: guard; 4 seeded stops selected with count; uncheck all disables `optimize-route` and shows hint; optimize shows store marker, numbered markers 1–4, polyline, summary distance/time/random/saved; click marker → popup fields → Mark Delivered confirm/cancel (confirm updates status, removes stop, recalculates; cancel no change); empty state + link to transactions when all To Ship routed orders delivered; legacy no-pin To Ship order excluded; geolocation not requested (no permission prompt/error); offline external requests aborted still renders provinces/markers/polyline; 12-stop optimize completes under 1s
- [x] T033 [P] [US4] Implement lazy `src/components/maps/RouteMap.tsx` per `contracts/ui-contract.md` US4: bundled province/city context polygons, optional silent tiles, store marker `route-store-marker`, numbered DivIcon markers `route-marker-<orderId>` with `data-stop-number`, polyline path `data-testid="route-polyline"`, stop popups with required test ids + `route-mark-delivered-<orderId>` callback, fit-bounds on plan change, `data-route-ready` readiness attribute
- [x] T034 [US4] Add guarded route `/dashboard/route` in `src/app/App.tsx` and implement `src/features/route/RouteOptimizationPage.tsx` + `route.css` per `contracts/ui-contract.md` US4: PersonnelShell, stop checkboxes default checked/selected count, hint + disabled Optimize at 0, optimize/summary formatting, lazy RouteMap, auto-recompute on selection change or Mark Delivered when stops remain, confirmation modal for Mark Delivered with storage/transition error handling and refresh, empty state linking to `/dashboard/transactions`
- [x] T035 [US4] Ensure route selection refresh reflects order changes from Transactions (stale order rejection error path) and vice versa; run route e2e + unit tests and confirm US4 scenarios pass

**Checkpoint**: US4 functional; routing algorithm, map, popups, and order status update work together.

---

## Phase 7: User Story 5 - Delivery pin at checkout (Priority: P2)

**Goal**: Checkout adds required City dropdown grouped by province and interactive Leaflet pin picker with center default, click/drag sync via point-in-polygon, out-of-area blocking, saved city/province/coords, flat ₱50 fee, and keyboard-only completion.

**Independent Test**: As Customer add item → checkout: no city preselected, submit blocked; choose Batangas City → map centers with center pin; click/drag into another service city → dropdown syncs; out-of-region/non-service pin blocks with inline error; valid order saves location, confirmation shows city/province; keyboard-only path works; order appears in Transactions and Route when To Ship.

- [x] T036 [US5] Write failing e2e tests in `tests/e2e/checkout-pin.spec.ts` per `contracts/ui-contract.md` US5: 20 city options grouped into 5 optgroups with placeholder, no preselection; place order without city blocked with error and no order stored; choose city → map centers at city center + pin + summary + clears error; click a polygon of another service city (projected map click using container data attributes) → pin moves + dropdown syncs; drag pin into another service city/outside → sync/error; out-of-region and non-service pin errors block submit; reselect city resets center pin + clears error; confirm order stores city/province/lat/lng, confirmation shows `confirmation-city`/`confirmation-province`, fee ₱50 unchanged; keyboard-only completion without touching map; offline external requests blocked still renders polygons/pin; order appears in Transactions with `City, Province`
- [x] T037 [P] [US5] Implement lazy `src/components/maps/PinPickerMap.tsx` per `contracts/ui-contract.md` US5 and research R4: bundled province/city polygons (highlight selected city), optional silent OSM tiles, draggable DivIcon pin `checkout-pin-marker`, center/fly on selected city, click & dragend resolve point-in-polygon through `src/data/geo.ts`, callbacks `onPinChange(lat,lng)`/`onCityResolved`, map state attributes (`data-pin-lat/lng`, `data-center-lat/lng`, `data-zoom`, `data-map-ready`), fit five provinces when no city
- [x] T038 [US5] Update `src/features/checkout/CheckoutPage.tsx` + `checkout.css` per `contracts/ui-contract.md` US5: required labeled City `<select>` with `<optgroup>` from `citiesByProvince()` (placeholder `Select a city`, no default), pin state + inline error `checkout-city-error` linked via `aria-describedby`, lazy PinPickerMap, map summary, submit blocking with no city/out-of-area/non-service error, successful `placeOrder` with `data-model.md` Order.city/province/latitude/longitude, confirmation city/province lines, flat ₱50 fee unchanged, keyboard-only path, existing checkout error behavior preserved
- [x] T039 [US5] Update existing customer e2e tests/helpers for the required city selection and seeded order IDs: choose a valid city in `tests/e2e/shop.spec.ts`, `tests/e2e/orders.spec.ts`, `tests/e2e/polish.spec.ts`, `tests/e2e/header.spec.ts` helper where checkout is submitted; adjust expected new order IDs (`ORD-0013`+), seeded transactions counts, and logout-reset assertions (12 products / 12 orders)
- [x] T040 [US5] Run checkout-pin e2e + full e2e/unit suite and fix any cross-story interactions (e.g., new live order visible in Transactions and route when moved To Ship)

**Checkpoint**: US5 functional; full customer → personnel loop works end to end.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [x] T041 [P] Accessibility sweep across dashboard/products/transactions/route/checkout: every control labeled, field errors associated (`aria-describedby`/`role="alert"`), dialogs focus-managed with Escape/backdrop, tabs keyboard/aria, chart summaries + canvas labels, map controls keyboard reachable, keyboard-only checkout, visible focus states; add missing e2e assertions/fixes
- [x] T042 [P] Resilience & migration sweep: verify legacy product threshold normalization (5), legacy/partial order → `No map pin` + excluded from route, malformed storage records discarded, storage failures roll back products/orders/cart with clear errors, stale Mark Delivered/status transition rejected, logout reset from every `/dashboard/*` route leaves exactly 12 products + 12 orders and clears unrelated keys untouched; add unit/e2e coverage for any gaps
- [x] T043 [P] Design fidelity + offline audit: compare all new screens side by side with `..\CAPSTONE` personnel/route/checkout screens and adjust CSS/layout/colors/typography; confirm no CDN URLs or remote asset references, all product images/GeoJSON/Leaflet CSS load locally, no external request required for map vectors/charts; check responsive desktop layout at common widths
- [x] T044 Run full quality gates: `npm test`, `npm run test:e2e`, `npm run build`; execute `quickstart.md` manual validation scenarios per story and record any fixes; confirm every FR/SC in `spec.md` is covered by tests/evidence (recorded in `validation.md`)
- [x] T045 Commit feature work on branch `002-personnel` (docs, tests, source, assets) and report completion with task/test summary and evidence
- [x] T046 Add unit fixtures/tests for OSRM `/table` and `/route` parsing, nearest-neighbour road-order selection, live provider fetches, and invalid responses.
- [x] T047 Add `src/data/osrm.ts` direct OSRM provider for `/table`, `/route`, GeoJSON geometry, waypoint snaps, and road totals.
- [x] T048 Add `cec:v1:route-cache` persistence with 5-entry eviction, coordinate-key invalidation, simplified geometry, and logout reset cleanup.
- [x] T049 Wire Route Optimization to live OSRM first, cache/fallback second, source badges, Retry, and road polyline geometry in `RouteMap`.
- [x] T050 Amend route specification, plan, research, data model, UI contract, quickstart, and validation traceability for real-road routing.
- [x] T051 Add search input field and button in checkout pin card; implement search logic to match service city names and set location resolution.
- [x] T052 Add 'Use my current location' button with geolocation handling and municipality resolution in checkout pin card.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies; T002/T003/T004 can run in parallel after T001 starts.
- **Foundational (Phase 2)**: depends on Setup. Tests T005–T010 can be authored in parallel; implementations T011–T016 depend on the corresponding failing tests and T004; T017 depends on T011–T016 only loosely (shell independent of data modules) but must exist before US1–US4 UI; T018 closes the phase.
- **User Stories (Phases 3–7)**: all depend on Foundational.
  - **US1 (Phase 3, P1)**: needs seed/analytics/products/map foundation from Phase 2; MVP.
  - **US2 (Phase 4, P1)**: needs `products.ts`, seed, shell; can start after Phase 2 and runs after/alongside US1 (touches `App.tsx` route list, mount sequential).
  - **US3 (Phase 5, P1)**: needs seeds, shop transitions, shell.
  - **US4 (Phase 6, P2)**: needs US3 concept (To Ship orders with pins) + `route.ts`; UI independent of Transactions page but shares status transition data.
  - **US5 (Phase 7, P2)**: needs `cities.ts`/`geo.ts`, checkout, shop placeOrder location; updates existing e2e customer flows.
- **Polish (Phase 8)**: depends on all stories.

### Within Each User Story

- Tests are written first and MUST fail before UI wiring within that story (T019→T020–T022, T024→T025–T026, T028→T029, T032→T033–T034, T036→T037–T038).
- Data layer tasks precede UI tasks; shared shell exists before story UI tasks.
- Each story closes with a test run checkpoint.

### Parallel Opportunities

- T002/T003/T004 in Setup; T005–T010 (test files) in Phase 2; T011–T016 data modules largely independent once types exist; T020/T021 (charts + map) in US1; US2 `ProductsPage` tests could be drafted while US1 runs; T033 `RouteMap` parallel with page wiring; T037 `PinPickerMap` parallel with CheckoutPage state wiring; T041/T042/T043 sweeps in parallel.

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 Setup → 2. Phase 2 Foundational → 3. Phase 3 US1 (dashboard) → **validate**: seeded dashboard cards/charts/low-stock/map online & offline.

### Incremental Delivery

1. Foundation → US1 dashboard (MVP) → US2 products (shop sync) → US3 transactions (fulfillment) → US4 route optimization → US5 checkout pin (closes customer→personnel loop) → Polish/gates.

### Notes

- `[P]` = different files, no dependency on another incomplete task.
- `[US1]`–`[US5]` labels map tasks to spec user stories for traceability.
- Verification gate before completion: `npm test`, `npm run test:e2e`, `npm run build` all green (constitution).
- Commit on branch `002-personnel`; never commit feature work directly to `main`.
