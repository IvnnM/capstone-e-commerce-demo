# Implementation Plan: Personnel Workspace & Route Optimization Demo

**Branch**: `002-personnel` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-personnel/spec.md`

## Summary

Turn the Personnel placeholder into the full browser-only CAPSTONE back office and complete the
customer checkout loop, modeled on the real `..\CAPSTONE` project:

- **Personnel workspace** on persistent routes `/dashboard` (overview + Chart.js 4 charts + Leaflet
  revenue choropleth), `/dashboard/products` (flat catalog CRUD + bundled preset images),
  `/dashboard/transactions` (Pending / To Ship / Delivered / Declined tabs, details, search,
  confirmed status actions), and `/dashboard/route` (Leaflet route optimization over To Ship orders
  with map pins).
- **Route optimization** over a bundled 20-city service network (four cities per Region IV-A
  province) using a compact weighted city graph + Dijkstra + nearest-neighbor visit order, store
  start/end at `13.9653472,121.0304496`, 35 km/h estimates, deterministic random-route comparison,
  and a local polyline — no geolocation and no routing service.
- **Checkout delivery pin**: required City dropdown grouped by province (no preselection), Leaflet
  pin picker centered on the chosen city, click/drag pin sync back to the dropdown via
  point-in-polygon, out-of-service-area blocking, flat ₱50 delivery fee, and keyboard-only
  completion via the dropdown.
- **Seed data**: 12 real DKAT products with bundled CAPSTONE images and 12 historically dated
  orders across five provinces, multiple months, and all four statuses, restored by the existing
  confirmed "Logout and reset data?" flow.

Everything stays client-side in `localStorage` under `cec:v1:`; maps render offline from bundled
normalized province GeoJSON, with OpenStreetMap tiles as an optional progressive enhancement.

## Technical Context

**Language/Version**: TypeScript 5.6, React 19, Vite 5 (Node.js 20+)

**Primary Dependencies**: existing `react`, `react-dom`, `react-router-dom` 6 (HashRouter),
`bootstrap` 5.3, `bootstrap-icons` 1.11; **add** `leaflet` 1.9.x, `react-leaflet` 5.x,
`@types/leaflet`, `chart.js` 4.x. Explicitly **not** added: `leaflet-routing-machine`,
`react-leaflet-cluster`, `react-chartjs-2`, tile/geocoder plugins.

**Storage**: browser `localStorage` under `cec:v1:` only — `cec:v1:session`, `cec:v1:products`,
`cec:v1:orders`, `cec:v1:cart`, reserved `cec:v1:draft:<key>`. Route selection/plan is in-memory
ephemeral UI state.

**Testing**: Vitest unit tests (`tests/unit`, node env, `MemoryStorage` helpers) for shop/product/
seed/order-ID/analytics/geo/route logic; Playwright e2e (`tests/e2e`, `msedge` channel, Vite dev
server `127.0.0.1:5173`) for each user story's critical path, including external requests blocked
to prove offline map rendering.

**Target Platform**: desktop Chrome, Edge, Firefox, Safari; static build with `base: './'`
(HashRouter); mobile best-effort

**Project Type**: single-page web application, frontend only (`src/` + `tests/` + `public/`)

**Performance Goals**: every screen usable in under 1 second on a standard desktop browser;
route of up to 12 selected stops computed and drawn in under 1 second; map route components and
province GeoJSON loaded lazily per chunk.

**Constraints**: no backend, remote API, database, or required network request; all branding,
product images, GeoJSON, Leaflet CSS, and fonts are bundled locally (copied from `..\CAPSTONE`,
never hotlinked); strict TypeScript (`noUncheckedIndexedAccess`, `noUnusedLocals`); keyboard-
accessible labeled controls; invalid/missing stored records discarded or normalized.

**Scale/Scope**: 2 roles, 2 demo accounts, 3 existing customer routes + checkout pin, 4 personnel
routes under `/dashboard/*`; 12 seeded products, 12 seeded orders, 20 service cities, 228 bundled
municipality polygons across 5 provinces; 1 feature, 5 user stories.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Local-First, Durable Data — PASS**: new collections (`products`, `orders`) persist through
  `src/data/db.ts` under `cec:v1:`; product `restockThreshold` normalizes to `5` when missing and
  legacy orders without city/coordinates read as "No map pin"; invalid records are discarded;
  logout reset still wipes all `cec:v1:` keys and reseeds 12 products + 12 orders relative to the
  reset time; no new storage keys outside the namespace.
- **II. Demo Auth & Role Integrity — PASS**: `/dashboard`, `/dashboard/products`,
  `/dashboard/transactions`, and `/dashboard/route` are wrapped in `RequireRole role="Personnel"`
  in `src/app/App.tsx`; customers are redirected to `/shop`, guests to `/login`; `/checkout` and
  `/orders` remain Customer-only; no new accounts or role rules.
- **III. Design Fidelity to the Real CAPSTONE — PASS**: personnel chrome (`#003366` header with
  "Welcome, <name>!" and date, `#023a4a` sidebar with real nav items, `#eff2f1` background,
  Inter, `#2d8d79` active states) is reused from `personnel.css` / `includes/personnel/*`; module
  layouts, tables, cards, tabs, and forms follow the real CAPSTONE personnel dashboard, product,
  transaction, route (`route.php`/`route.js`), and checkout (`checkout_view.php`/`map_handler.js`)
  screens; real DKAT product images copied into `public/assets/images/products/`; GeoJSON copied
  from `..\CAPSTONE\predictive\geojsonData`.
- **IV. Test-First Delivery (NON-NEGOTIABLE) — PASS**: each story starts with failing unit tests
  (pure data/analytics/geo/route functions) and a failing Playwright spec before/with UI wiring;
  gates remain `npm test`, `npm run test:e2e`, `npm run build`.
- **V. Simple, Typed, Accessible UI — PASS**: only two runtime dependencies added, each justified
  in `research.md` (Leaflet for the mandated interactive maps, Chart.js 4 for charts as required);
  thin in-repo wrappers replace extra wrapper libraries; map modules lazy-loaded; labeled
  controls, field-associated errors, keyboard-only checkout path, dialogs reuse `Modal`.

**Post-design re-check (Phase 1)**: All gates still pass. No violations to track in Complexity
Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/002-personnel/
├── plan.md              # This file
├── research.md          # Phase 0 decisions (Leaflet/Chart.js/geo/routing/testing)
├── data-model.md        # Phase 1 entities, seed catalog/orders, normalization, storage
├── quickstart.md        # Phase 1 validation guide per user story
├── contracts/
│   └── ui-contract.md   # Routes, guards, test ids, map/chart/pin/route behavior
├── checklists/
│   └── requirements.md  # Spec quality checklist (complete)
├── spec.md              # Feature specification
└── tasks.md             # Phase 2 task breakdown (/speckit.tasks)
```

### Source Code (repository root)

```text
capstone-e-commerce-demo/
├── package.json / package-lock.json        # add leaflet, react-leaflet, @types/leaflet, chart.js
├── vite.config.ts                          # manualChunks for maps/charts if needed
├── public/
│   └── assets/
│       └── images/
│           ├── logo.png, Product1-3.png    # existing CAPSTONE assets
│           └── products/                   # 12 bundled product images, copied from CAPSTONE uploads
│               ├── dry-acid-5kg.png, fujichlon.png, dicalite.png, muriatic-acid.png,
│               ├── neo-chlor.png, algae-off.png, dry-acid-25kg.png, dadi-de-powder.png,
│               ├── leaf-scoop.png, telescopic-handle.png, vacuum-head.png, filter-parts.png
├── src/
│   ├── types/
│   │   └── entities.ts                     # Product.restockThreshold; Order city/province/lat/lng;
│   │                                       # ServiceCity, CityFeature, RoutePlan, DashboardStats
│   ├── data/
│   │   ├── db.ts                           # cec:v1: storage helpers (existing)
│   │   ├── products.ts                     # product CRUD, validation, status, normalization
│   │   ├── seed.ts                         # 12 products + buildSeedOrders(now), ensure/reseed
│   │   ├── shop.ts                         # order read/write, max-suffix IDs, status transitions,
│   │   │                                   # cart pruning on product delete, placeOrder with location
│   │   ├── analytics.ts                    # dashboard stats, trend, province/city revenue, top products
│   │   ├── cities.ts                       # 20 service cities, provinces, city centers, name aliases
│   │   ├── geo.ts                          # lazy GeoJSON loaders, point-in-polygon, region/service tests
│   │   ├── route.ts                        # haversine, city graph, Dijkstra, nearest neighbor,
│   │   │                                   # random-route comparison, RoutePlan builder
│   │   └── geo/                            # normalized CAPSTONE GeoJSON (properties stripped)
│   │       ├── batangas.json, cavite.json, laguna.json, quezon.json, rizal.json
│   ├── components/
│   │   ├── Modal.tsx, LogoutDialog.tsx, RoleSwitch.tsx, CustomerNavbar.tsx   # existing
│   │   ├── charts/
│   │   │   └── ChartCanvas.tsx             # thin Chart.js 4 React wrapper (create/destroy/update)
│   │   ├── maps/
│   │   │   ├── ProvinceChoroplethMap.tsx   # lazy: dashboard revenue map + legend + popups
│   │   │   ├── RouteMap.tsx                # lazy: store, numbered stops, polyline, popups
│   │   │   └── PinPickerMap.tsx            # lazy: checkout pin, drag/click, city center sync
│   │   └── personnel/
│   │       ├── PersonnelShell.tsx          # header, sidebar nav, role switch, logout, confirm
│   │       └── personnel-shell.css         # shared #003366 header/#023a4a sidebar shell styles
│   ├── features/
│   │   ├── dashboard/
│   │   │   ├── DashboardPage.tsx           # overview: stat cards, charts, map, low stock
│   │   │   ├── DashboardCharts.tsx         # lazy/bundled chart sections using ChartCanvas
│   │   │   └── dashboard.css
│   │   ├── products/
│   │   │   ├── ProductsPage.tsx            # list/search/filter/CRUD form/image picker/delete
│   │   │   └── products.css
│   │   ├── transactions/
│   │   │   ├── TransactionsPage.tsx        # tabs/search/details/confirmed status actions
│   │   │   └── transactions.css
│   │   ├── route/
│   │   │   ├── RouteOptimizationPage.tsx   # stop selection, optimize, summary, map, Mark Delivered
│   │   │   └── route.css
│   │   ├── checkout/
│   │   │   ├── CheckoutPage.tsx            # add city dropdown + pin picker + location errors
│   │   │   └── checkout.css
│   │   └── shop/ShopPage.tsx, orders/OrdersPage.tsx  # existing; adapt product/order type usage
│   ├── app/
│   │   ├── App.tsx                         # add /dashboard/products, /transactions, /route routes
│   │   └── guards.tsx                      # existing RequireRole reused
│   └── styles/capstone/                    # existing adapted CAPSTONE CSS
└── tests/
    ├── unit/
    │   ├── helpers.ts                      # existing MemoryStorage helpers
    │   ├── shop.test.ts                    # update for seeded orders, new IDs, location fields
    │   ├── seed.test.ts                    # 12 products, 12 orders, dates, statuses, provinces
    │   ├── products.test.ts                # CRUD, validation, default threshold, rollback
    │   ├── analytics.test.ts               # stat cards, charts, province/city/top/low-stock
    │   ├── geo.test.ts                     # point-in-polygon, service-city lookup, aliases
    │   ├── route.test.ts                   # haversine, Dijkstra, nearest neighbor, time/savings
    │   └── auth.test.ts, db.test.ts, roles.test.ts  # existing (regression)
    └── e2e/
        ├── dashboard.spec.ts               # US1 dashboard cards, charts, map, low stock
        ├── products.spec.ts                # US2 CRUD/search/filter/validation/shop sync
        ├── transactions.spec.ts            # US3 tabs/search/status transitions/decline restore
        ├── route.spec.ts                   # US4 select/optimize/map/summary/Mark Delivered/offline
        ├── checkout-pin.spec.ts            # US5 city select, pin sync, out-of-area, keyboard
        ├── login.spec.ts, orders.spec.ts, shop.spec.ts, header.spec.ts,
        │   polish.spec.ts, design.spec.ts  # existing; update IDs/seed counts/sidebar expectations
```

**Structure Decision**: single frontend-only React SPA (Vite) mirroring the existing repository
layout. New domain logic stays in pure modules under `src/data/` (unit-testable without DOM or
Leaflet), reusable UI primitives under `src/components/`, and screen modules under
`src/features/<module>/`. CSS adapts real CAPSTONE module markup/palette; all assets and GeoJSON
are copied/bundled locally.

## Complexity Tracking

No constitution violations; no complexity exceptions required.
