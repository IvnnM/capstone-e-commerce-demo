# Phase 0 Research: Personnel Workspace & Route Optimization Demo

**Feature**: `002-personnel` | **Date**: 2026-12-19

All technical unknowns were resolved from the real CAPSTONE project (`..\CAPSTONE`), the existing
demo code in this repository, and the approved spec; no open clarifications remain.

## R1. Map stack and rendering

- **Decision**: Add `leaflet` 1.9.x, `react-leaflet` 5.x, and `@types/leaflet`. Import
  `leaflet/dist/leaflet.css` locally; never load Leaflet from a CDN. Build all maps from reusable
  local components under `src/components/maps/`, each lazy-loaded with `React.lazy` +
  `Suspense` fallback so Leaflet code is split out of the initial bundle. Use `L.divIcon` HTML
  badges/pins instead of Leaflet's default PNG marker icons (avoids missing-asset 404s and makes
  numbered stops readable). Call `map.invalidateSize()` after mount/resize where needed; clean up
  via react-leaflet unmount semantics.
- **Rationale**: The spec mandates real Leaflet interaction (zoom, pan, click, drag, popups). The
  react-leaflet wrapper keeps components declarative while the tiny API surface is already
  covered by `@types/leaflet`. Local CSS keeps the app fully offline.
- **Alternatives considered**: Raw Leaflet hooks only (more imperative lifecycle code, risk of
  leaks — rejected); `leaflet-routing-machine` (requires remote OSRM, breaks offline, adds a
  deprecated dependency — explicitly rejected); CDN Leaflet (breaks offline and violates bundled
  assets rule — rejected).

## R2. Offline-first province and city boundaries

- **Decision**: Copy the five Region IV-A GeoJSON files from
  `..\CAPSTONE\predictive\geojsonData` (`BATANGAS`, `CAVITE`, `LAGUNA`, `QUEZON`, `RIZAL`) into
  `src/data/geo/<province>.json`, normalized at copy time: keep only `MUNICIPALI`, `PROVINCE`, and
  geometry; strip the ~20 unused attribute columns; round coordinates to 5 decimals. Load each
  province with a dynamic `import()` so Vite emits lazy JSON chunks (only the provinces needed by a
  map are fetched from the static server, no external request). Online tiles: add an optional OSM
  tile layer to Leaflet maps with attribution, but never wait for tiles and never show an error if
  tiles fail. Default map background is a neutral bundled color; polygons, markers, and polylines
  are all local vectors.
- **Rationale**: Real boundary fidelity for all 5 provinces (228 polygons, 142 unique
  municipalities) while keeping initial JS small and maps functional with no network. Stripping
  properties and rounding cuts the 2.5 MB source substantially and keeps git/diff sizes sane.
  Province property values and incumbent name variants are normalized in `src/data/cities.ts` and
  `src/data/geo.ts`.
- **Alternatives considered**: Fetching raw GeoJSON from `..\CAPSTONE` or a CDN (not portable,
  not offline — rejected); bundling all five files in the main chunk (slower first paint —
  rejected); `leaflet` `L.geoJSON` against remote Nominatim/OSM boundaries (network dependency —
  rejected).

## R3. Service cities, centers, and point-in-polygon sync

- **Decision**: Define a 20-city **service network** (four per province) in `src/data/cities.ts`:
  - Batangas: Batangas City, Lipa City, Tanauan City, Nasugbu
  - Cavite: Dasmariñas City, Imus City, Tagaytay City, Kawit
  - Laguna: Calamba City, Santa Rosa City, Biñan City, San Pablo City
  - Quezon: Lucena City, Tayabas City, Lucban, Atimonan
  - Rizal: Antipolo City, Cainta, Taytay, Tanay

  Each city record has a stable slug id, display name, province, bundled center
  `{ latitude, longitude }`, and a `geojsonName` alias (normalizes CAPSTONE's uppercase variants:
  `CITY OF DASMARIAS` → `Dasmariñas City`, `CITY OF BIAN` → `Biñan City`, `BATANGAS CITY`, etc.).
  Centers are representative interior points computed at data-prep time from the largest polygon
  of the matching feature (guaranteed inside the polygon), not naive bounding-box centers, so a
  default pin can never fall outside its city. Point-in-polygon is ray casting over every polygon
  ring of the five provinces; first hit yields the normalized municipality and province.
  - All five provinces' 228 polygons are bundled for the dashboard choropleth.
  - The checkout City dropdown lists the 20 service cities grouped by province (`<optgroup>`);
    clicks inside a Region IV-A polygon that is not a service city show the inline out-of-service-
    area error and do not change the dropdown.
  - Dashboard city revenue uses the order city/province; non-service polygons show neutral fill
    and a popup with 0 orders and ₱0.
- **Rationale**: A 20-node network matches the route graph decision, keeps dropdowns compact, and
  makes pin ↔ city dropdown sync deterministic and testable. Interior-point centers avoid the
  bbox-center problem (e.g., coastal/multi-part municipalities whose bbox center is in water or a
  neighbor).
- **Alternatives considered**: All 142 municipalities in the dropdown and graph (heavier data
  prep, slower routes, and seeded orders only cover major cities anyway — rejected for demo
  scope); bbox centroids (unreliable containment — rejected); leaflet-geosearch/geocoder (remote,
  offline-hostile — rejected).

## R4. Checkout pin picker interaction

- **Decision**: `src/components/maps/PinPickerMap.tsx` (lazy) renders the five province polygons
  (or the selected city's polygon highlight) plus one draggable pin marker. State lives in
  `CheckoutPage` as `{ cityId, latitude, longitude, status }`:
  - Initial: `cityId = ''`, no pin (or hidden pin) and `place-order` blocked with a message.
  - Choosing a city: map flies/sets view to the city center at zoom ~11–12 and places the pin at
    that center.
  - Clicking the map or dragging the pin (`dragend`): run point-in-polygon; inside a service city
    → move pin and update dropdown to that city; inside Region IV-A but not a service city →
    retain last valid pin? No: show the out-of-service-area error and block submit; outside all
    polygons → out-of-region error and block submit. The pin marker remains where dropped so the
    user sees why; the stored order is never created until valid.
  - Resetting to a valid city via dropdown restores the center pin and clears the error.
  - Keyboard path: city `<select>` is a standard labeled control; choosing a city leaves the
    default center pin, so a keyboard-only user can submit without touching the map.
  - Pin/click only modifies local checkout state; `placeOrder` receives `cityId`/`city`,
    `province`, `latitude`, `longitude`.
- **Rationale**: Satisfies FR-037–FR-045 and keeps map state out of storage until the order is
  placed.
- **Alternatives considered**: `L.marker` with a draggable icon and imperative map events (works,
  but react-leaflet's `useMapEvents`/eventHandlers is cleaner inside our wrapper — chosen inside
  PinPickerMap); geolocation "use my location" button (not required, adds permission noise —
  rejected).

## R5. Charts with Chart.js 4

- **Decision**: Add `chart.js` 4.x only. Create a thin local `ChartCanvas` wrapper that registers
  only the controllers/elements/scales needed (`LineController`, `BarController`,
  `DoughnutController`, `LineElement`, `PointElement`, `BarElement`, `ArcElement`,
  `CategoryScale`, `LinearScale`, `Tooltip`, `Legend`, `Filler`) and creates/destroys a
  `new Chart(canvas, config)` in `useEffect`, updating `chart.data`/`chart.update()` on changes.
  Three chart sections on the dashboard:
  - Sales trend (line, last 12 monthly buckets of non-Declined revenue),
  - Revenue by province (doughnut, fixed Batangas/Cavite/Laguna/Quezon/Rizal order, zero included),
  - Top products (horizontal bar, top 5 by units from non-Declined orders).
  Every chart section also renders an accessible text summary/list (province amounts, product
  units, monthly values) and explicit `empty` message when there is no data, and the canvas has
  `role="img"` + `aria-label`. Sections use `data-testid`s from the UI contract so Playwright can
  assert values without reading canvas pixels.
- **Rationale**: Satisfies the approved Chart.js 4 requirement without adding `react-chartjs-2`;
  tree-shaken registration and destroy-on-unmount avoid memory leaks. Text summaries make charts
  accessible and e2e-testable.
- **Alternatives considered**: `react-chartjs-2` (extra wrapper dependency, explicitly avoided —
  rejected); hand-rolled SVG charts (contradicts the approved Chart.js decision — rejected).

## R6. Routing algorithm and RoutePlan (real roads revision)

- **Decision**: Live routing in `src/data/osrm.ts` calls public OSRM `/table` for road distances/durations and `/route` for GeoJSON road geometry. Pure fallback functions remain in `src/data/route.ts`. Successful live plans are stored under `cec:v1:route-cache` by `src/data/routeCache.ts` (5 entries, simplified geometry). On network failure, use the matching cache or a labeled 35 km/h straight-line fallback with Retry.
  - `haversineKm(a, b)` great-circle distance between city/order coordinates.
  - City graph: nodes = `store` (`13.9653472,121.0304496`) + the 20 service cities; edges connect
    all node pairs (complete undirected graph) weighted by haversine km. Because edge weights are
    metric, Dijkstra reproduces direct distances while providing real `dijkstra(start, end)` path
    results for any node pair (path includes intermediate waypoints if a non-complete graph variant
    is swapped in later).
  - Stop assignment: a To Ship order's stop uses its stored `{latitude, longitude}`; for route
    distance it is associated with its city's graph node (orders are in service cities; if a
    stored order has coordinates outside the service set, compute direct haversine to/from graph
    endpoints rather than dropping it). Selected stops are the unique orders the Personnel user
    checked (default all).
  - Visit order: nearest-neighbor starting at the store, at each step picking the unvisited stop
    with the shortest Dijkstra path distance from the current node (tie-break by order ID), then
    returning to the store. A single stop yields `store → stop → store`.
  - Random comparison: deterministically shuffle the same selected stops (seeded PRNG from the
    sorted order IDs + stop count; fallback identity), prepend store, append store, sum legs;
    `minutesSaved = max(0, round1(randomMinutes - optimalMinutes))`.
  - Time: `km / 35 * 60` minutes, displayed with 1 decimal and `min`; distance displayed with 1
    decimal + `km`.
  - Polyline: straight line segments in visit order (`store → stops… → store`); numbered marker
    badges 1..N at stop coordinates, store marker distinct. Map fits bounds of all points.
  - `RoutePlan` is ephemeral React state on `/dashboard/route`; recalculated when selection
    changes or a stop is marked Delivered (removed by status transition; remaining selected stops
    recomputed). No geolocation calls anywhere.
- **Rationale**: Mirrors the real CAPSTONE `route.js` (Dijkstra graph + nearest-neighbor + 35 km/h
  vs random route) while removing geolocation and server dependencies. 21 nodes × 12 stops is
  sub-millisecond, well under the 1-second SC.
- **Alternatives considered**: Brute-force TSP permutations (12! impossible — rejected); external
  OSRM/Google directions (network dependency — rejected); `leaflet-routing-machine` (rejected as
  in R1).

## R7. Product catalog, images, and seed data

- **Decision**:
  - Extend `Product` with `restockThreshold: number` (integer ≥ 0, default `5`). Normalize missing
    threshold to `5` on read; discard records with invalid fields. Status: `stock === 0` →
    **Out of stock**; `0 < stock <= restockThreshold` → **Low stock**; else **In stock**.
  - Copy 12 bundled PNGs into `public/assets/images/products/` (first 6 already exist; add
    `dry-acid-25kg.png`, `dadi-de-powder.png`, `leaf-scoop.png`, `telescopic-handle.png`,
    `vacuum-head.png`, `filter-parts.png` from `..\CAPSTONE\modules\inventory_management_system\
    product\uploads`, renaming to slug filenames). The image picker presents these 12 bundled
    presets (radio cards showing thumbnail + name); no uploads.
  - Seed 12 real DKAT products (table in `data-model.md`), with three low-stock/out-of-stock
    examples (`leaf-scoop` 4/5, `vacuum-head` 3/5, `filter-parts` 0/5) so the dashboard low-stock
    table and shop out-of-stock state are demonstrable from first load.
  - Seed 12 historical orders (details in `data-model.md`): statuses 3 Pending, 4 To Ship,
    3 Delivered, 2 Declined across all five provinces, multiple service cities, spread over months
    of the trailing 12 months relative to the seed/reset time. Orders are built by
    `buildSeedOrders(now)` so charts always populate regardless of demo date; unit tests pass a
    fixed `now` for determinism. Seeded items reference real seeded products with real prices;
    seeded stock values represent current on-hand stock (snapshots do not re-decrement on seed).
  - Order IDs: new orders use `max numeric suffix of all stored ORD-#### IDs + 1`, zero-padded to
    4 digits (`ORD-0013` after seeding), never `orders.length + 1` (safe after deletions/legacy).
  - Product IDs: slug of the name (`kebab-case`, ASCII) with `-2`, `-3`… suffix on collision.
- **Rationale**: Satisfies FR-046/FR-048, gives every dashboard/chart/route screen meaningful
  first-load data, and keeps deterministic tests.
- **Alternatives considered**: Shipping extra image files but not used in seed (clutter —
  rejected); remote image URLs (violates offline/bundled assets — rejected); static ISO dates in
  seed (would age out of the 12-month trend window — rejected).

## R8. Storage migration, normalization, and rollback

- **Decision**:
  - Keep `src/data/db.ts` helpers unchanged. Add strict read validators in
    `src/data/products.ts` and `src/data/shop.ts`: products accept legacy records without
    `restockThreshold` and normalize to `5`; unknown/invalid fields cause record rejection.
    Orders accept legacy records without `city`/`province`/`latitude`/`longitude` and mark them
    `hasMapPin = false`; partial/invalid location fields are stripped to no-map-pin rather than
    crashing. Valid new orders always persist all four.
  - Product mutations (create/update/delete) are single-collection saves with try/catch; delete
    also prunes the `cart` collection, and failure of the second write rolls back the first
    (write product list → save cart; on error restore both).
  - Order status changes continue through `updateOrderStatus` (existing rollback: orders +
    products stock on Decline once). `placeOrder` accepts location fields and writes products,
    orders, cart with existing rollback.
  - Cross-tab stale Mark Delivered / To Ship / Decline uses the existing state-transition guard
    (`not-found` / `invalid-transition` → clear error, no partial change).
- **Rationale**: Meets FR-018/FR-027/FR-048 and constitution Principle I without a storage version
  bump.
- **Alternatives considered**: Renaming `cec:v1:` keys to v2 (unnecessary breakage — rejected);
  silent full reset on malformed JSON (data loss — rejected; existing behavior of returning [] /
  discarding records kept).

## R9. Testing strategy (test-first)

- **Decision**:
  - **Unit (Vitest, node env)**: pure modules only — `products` (validation/CRUD rollback via
    `installStorage`), `seed` (counts, 12×12, statuses, provinces, relative months, reset),
    `shop` (regression + new order IDs, location persistence, no-map-pin handling, decline stock
    restore once), `analytics` (cards exclude Declined from revenue, 12-month trend buckets,
    province zeros, top 5 units/revenue, low-stock list, city revenue map data),
    `geo` (point-in-polygon with bundled fixtures, service-city mapping, outside-region), `route`
    (haversine sanity, Dijkstra shortest path on graph, nearest-neighbor order, start/end store,
    single stop, 12 stops speed, optimal/random/savings, time at 35 km/h). Geo/route modules avoid
    importing Leaflet.
  - **E2E (Playwright, msedge)**: one spec per story (`dashboard`, `products`, `transactions`,
    `route`, `checkout-pin`) plus updates to existing specs for seeded counts/IDs and sidebar
    nav. Map offline proof: `page.route(/tile\.openstreetmap\.org/, r => r.abort())` or block
    all non-localhost requests; assert polygons/markers/path still visible. Canvas charts
    asserted via summary lists + `canvas`/empty-state test ids. Drag/click tests use Leaflet map
    container coordinates (e.g., click a city center projected via container pixel math or
    dispatch Leaflet events through clicking projected points computed in-page using bundled city
    centers and map bounds exposed via data attributes? Simpler: expose current center/zoom on
    `data-center`/`data-zoom` of map container for tests and compute pixel from lat/lng using
    container size; or click the visible city polygon `<path data-testid="city-polygon-...">`
    for checkout click sync and use synthetic drag for pin). Prefer clicking polygon path for
    city-sync test and keyboard/mouse drag for pin movement; assert dropdown updates.
  - Each story is red before implementation; `npm test`, `npm run test:e2e`, `npm run build` are
    the merge gates.
- **Rationale**: Constitution Principle IV; heavy pure-function coverage keeps Leaflet interaction
  tests small and stable.
- **Alternatives considered**: jsdom/React Testing Library component tests (new dependency; e2e
  covers DOM — rejected); canvas screenshot diffing (brittle — rejected).

## R10. UI chrome and CAPSTONE design mapping

- **Decision**: Extract the current `DashboardPage` header/sidebar into
  `src/components/personnel/PersonnelShell.tsx` and reuse it on all four `/dashboard/*` screens.
  Sidebar nav links (with `NavLink` active styling) mirror the real CAPSTONE personnel sidebar:
  Dashboard (`/dashboard`), Products (`/dashboard/products`), Transactions
  (`/dashboard/transactions`), Route Optimization (`/dashboard/route`), plus existing profile,
  RoleSwitch, and Logout confirmation. Each screen adapts the real CAPSTONE module styling:
  cards/stat tiles + chart grids from `modules/geographic_information_system/dashboard`, product
  table/form from `modules/inventory_management_system/product`, transaction tabs/cards from
  `modules/sales_management_system/transaction`, route list/map/summary from
  `modules/geographic_information_system/route_optimization/route.php`, and checkout column
  layout from `modules/sales_management_system/transaction/payment/checkout_view.php`.
- **Rationale**: Constitution Principle III fidelity; one shell keeps personnel navigation
  consistent and testable.
- **Alternatives considered**: Separate sidebar per page (duplication — rejected); Bootstrap JS
  tabs/modals (custom accessible React tabs/dialog via existing `Modal` — rejected for bundle and
  control).
