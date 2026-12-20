# UI Contract: Personnel Workspace & Route Optimization Demo

**Feature**: `002-personnel` | **Date**: 2026-12-19

Routes are React Router paths inside a `HashRouter` (URLs appear as `/#/dashboard/...`).
All rule behavior below is implemented in routing/data layers, not via hidden controls.

## Route Guard Matrix

| Path | Guest | Signed in as Customer | Signed in as Personnel |
|------|-------|-----------------------|------------------------|
| `/` | Landing page | redirect → `/shop` | redirect → `/dashboard` |
| `/login` | Login page | redirect → `/shop` | redirect → `/dashboard` |
| `/shop` | Shop (guest allowed) | Shop | redirect → `/dashboard` |
| `/checkout` | redirect → `/login?next=%2Fcheckout` | Checkout + delivery pin | redirect → `/dashboard` |
| `/orders` | redirect → `/login?next=%2Forders` | Customer orders | redirect → `/dashboard` |
| `/dashboard` | redirect → `/login` | redirect → `/shop` | Dashboard overview (US1) |
| `/dashboard/products` | redirect → `/login` | redirect → `/shop` | Products & inventory (US2) |
| `/dashboard/transactions` | redirect → `/login` | redirect → `/shop` | Transactions (US3); `?tab=` selects tab |
| `/dashboard/route` | redirect → `/login` | redirect → `/shop` | Route optimization (US4) |
| `*` | NotFound → `/` | NotFound → `/shop` | NotFound → `/dashboard` |

- All personnel routes are wrapped in the existing `<RequireRole role="Personnel">`; redirects
  use `replace`.
- Transactions tab query values: `pending` (default when absent/unknown), `to-ship`,
  `delivered`, `declined`. Dashboard card links open `/dashboard/transactions?tab=pending`,
  `?tab=to-ship`, `?tab=delivered`; tab clicks update the query param.

## Personnel Shell (shared by all `/dashboard/*` screens)

Markup reuses CAPSTONE personnel chrome class names: `.dashboard-page`, `.personnel-header`
(`#003366`), `.personnel-welcome` ("Welcome, {name}!"), `.personnel-date` (today's long date),
`.personnel-shell`, `.personnel-sidebar` (`#023a4a`), `.profile-section`, `.sidebar-controls`,
`.sidebar-nav`, `.personnel-main`.

| Element | Content | Test id / behavior |
|---------|---------|--------------------|
| Profile name | `{session.name}` | `signed-in-user` |
| Role line | `{session.role} · {session.email}` | — |
| Role switch | existing `RoleSwitch` | `role-switch` (existing behavior) |
| Logout button | existing dialog flow | `logout`, dialog `cancel-logout` / `confirm-logout` (existing) |
| Sidebar nav | ordered links with icons: Dashboard (`/dashboard`), Products (`/dashboard/products`), Transactions (`/dashboard/transactions`), Route Optimization (`/dashboard/route`) | `nav-dashboard`, `nav-products`, `nav-transactions`, `nav-route`; active link gets `.active` + `aria-current="page"` |
| Sidebar container | accessible label "Personnel navigation" | `personnel-sidebar` |

Logout confirm keeps the existing behavior: wipe every `cec:v1:` key → reseed 12 products + 12
freshly dated orders → clear session → `/#/login`. Works from every `/dashboard/*` route.

## US1 Dashboard (`/dashboard`)

Root: `data-testid="dashboard-page"`.

### Stat cards

| Card | Value | Test ids | Behavior |
|------|-------|----------|----------|
| Total Transactions | count of all stored orders (`12` seeded) | card `stat-transactions`, value `stat-transactions-value` | not a link |
| Total Revenue | sum of `total` of non-Declined orders (`₱14,210` seeded) | card `stat-revenue`, value `stat-revenue-value` | not a link |
| Pending Orders | count status `Pending` (`3` seeded) | link `stat-pending-link` → `/dashboard/transactions?tab=pending`, value `stat-pending-value` | `<Link>` |
| To Ship | count status `To Ship` (`4` seeded) | link `stat-to-ship-link` → `/dashboard/transactions?tab=to-ship`, value `stat-to-ship-value` | `<Link>` |
| Delivered | count status `Delivered` (`3` seeded) | link `stat-delivered-link` → `/dashboard/transactions?tab=delivered`, value `stat-delivered-value` | `<Link>` |

Values use `formatPeso` for revenue (`₱14,210`) and plain integers for counts.

### Charts (Chart.js 4 via local `ChartCanvas`)

Each section is a labeled panel containing a `<canvas role="img" aria-label="…">` plus a text
summary list with the same numbers (for accessibility and e2e assertions).

| Section | Test ids | Data rules |
|---------|----------|------------|
| Sales trend (last 12 months, line) | section `sales-trend-chart`, canvas `sales-trend-canvas`, rows `sales-trend-month-0`…`-11` (oldest first; text month label + formatted peso), empty note `sales-trend-empty` | sums non-Declined order totals per calendar month; explicit empty state `No sales yet.` when no previous orders exist in the window |
| Revenue by province (doughnut) | section `province-revenue-chart`, canvas `province-revenue-canvas`, rows `province-revenue-Batangas`, `-Cavite`, `-Laguna`, `-Quezon`, `-Rizal` (text includes province, amount, percent), empty note `province-revenue-empty` | fixed 5 provinces; zero value/0% when none; empty note `No revenue yet.` shown as a note when all zero (rows still list ₱0) |
| Top products (bar, top 5 by units) | section `top-products-chart`, canvas `top-products-canvas`, rows `top-product-0`…`-4` (text includes name, units, peso revenue), empty `top-products-empty` | non-Declined order items; units desc, revenue desc, name asc |
| Low stock table | section `low-stock-table`, rows `low-stock-<productId>`, cells `low-stock-current-<productId>`, `low-stock-threshold-<productId>`, empty `low-stock-empty` | products with `stock <= restockThreshold`; empty text `All products are above their restock threshold.` |

Seeded expectations: top 5 = Dicalite (4 units, ₱1,800), Dadi De Powder (4, ₱1,520),
Fuji Chlon 70% (3, ₱3,600), Neo-Chlor (3, ₱1,440), Dry Acid 5kg (3, ₱1,050); low stock rows =
Vacuum Head (3/5), Leaf Scoop (4/5), Filter Parts (0/5). Zero-order state: cards all 0/₱0, charts
show the empty notes, map neutral.

### Revenue map (Leaflet, lazy)

| Element | Test ids / behavior |
|---------|---------------------|
| Section / map | `revenue-map`, map container `revenue-map-canvas`; fits Region IV-A bounds; scroll zoom + drag pan enabled; legend `revenue-map-legend` lists Batangas, Cavite, Laguna, Quezon, Rizal |
| Polygons | all 228 bundled municipality polygons from normalized CAPSTONE GeoJSON; `data-testid="city-polygon-<polygonSlug>"` on each vector path; fill choropleth from neutral (`#e5e7eb`, zero/Paid) through teal/blue intensity by non-Declined city revenue; hover highlight; city boundaries always visible offline |
| Popup (on polygon click) | `city-popup` containing `city-popup-name` (municipality display name), `city-popup-province`, `city-popup-orders` (`N orders`), `city-popup-revenue` (`₱x,xxx`), `city-popup-top-product` (product name or `—` when no orders) |
| Offline | polygons, legend, popups, and numbers come from bundled data; optional OSM tile layer failures are ignored and show no error |

## US2 Products (`/dashboard/products`)

Root: `data-testid="products-page"`.

| Element | Test id | Behavior |
|---------|---------|----------|
| Search input | `products-search` (label `Search products`) | filters by name case-insensitively, immediate; clears on empty string |
| Status filter `<select>` | `products-status-filter` (label `Stock status`) | options: `all` (All statuses), `in-stock` (In stock), `low-stock` (Low stock), `out-of-stock` (Out of stock) |
| Add button | `add-product` (`Add Product`) | opens empty create dialog |
| List | `products-list`; row `product-row-<id>` | shows `product-image-<id>`, name, description, `product-price-<id>` (`₱…`), `product-stock-<id>` (number), `product-threshold-<id>` (number), `product-status-<id>` (exact text `In stock` / `Low stock` / `Out of stock`), buttons `product-edit-<id>`, `product-delete-<id>` |
| Empty filter result | `products-empty` | `No products match your search or filter.` |
| Storage error banner | `products-error` (`role="alert"`) | clear error; catalog unchanged |

Product form dialog (uses `Modal`, dialog title `Add product` or `Edit product`, testid
`product-form`):

| Field | Control test id | Rules / error test id |
|-------|-----------------|-----------------------|
| Name (required text) | `product-name` | trimmed non-empty; error `product-error-name`: `Product name is required.` |
| Description (optional textarea) | `product-description` | may be empty |
| Price (required number) | `product-price` | finite `>= 0`; error `product-error-price`: `Enter a price of 0 or more.` |
| Stock (required number) | `product-stock` | integer `>= 0`; error `product-error-stock`: `Stock must be a whole number of 0 or more.` |
| Restock threshold (required number) | `product-threshold` | integer `>= 0`; error `product-error-threshold`: `Restock threshold must be a whole number of 0 or more.` |
| Image (radio preset grid) | `product-image-<slug>` for each of the 12 bundled images, label with thumbnail + readable name | one required; error `product-error-image`: `Choose a product image.` |
| Save button | `save-product` | validates; saves; closes dialog; refreshes list; errors from storage stay in dialog and show `products-error`-style alert message |
| Cancel button | `cancel-product` | closes without saving |

Create generates a unique slug id (`kebab-case` ASCII name, `-2` suffix on collision); edit
preserves the id. Delete opens a confirmation `Modal` titled `Delete product?` with warning that
the product is removed from the shop and cart (existing order snapshots remain), buttons
`cancel-delete-product` and `confirm-delete-product`. After delete, product disappears from list
and customer shop/cart. Shop out-of-stock behavior: `stock === 0` renders `Out of stock` and
disables adding to cart.

## US3 Transactions (`/dashboard/transactions`)

Root: `data-testid="transactions-page"`.

| Element | Test ids | Behavior |
|---------|----------|----------|
| Search input | `transactions-search` (label `Search transactions`) | filters active tab by order ID, customer name, or email, case-insensitive |
| Tabs | `tab-pending`, `tab-to-ship`, `tab-delivered`, `tab-declined` with count badges `tab-count-pending`, `tab-count-to-ship`, `tab-count-delivered`, `tab-count-declined` | buttons with `role="tab"` / `aria-selected`; counts across all orders (not search-filtered); clicking updates `?tab=`; `?tab=` deep link works |
| Order card | `transaction-order-<id>` | shows order id, `order-date-<id>`, `order-status-<id>`, `order-customer-<id>`, `order-email-<id>`, `order-phone-<id>`, `order-address-<id>`, `order-location-<id>` (`City, Province` or exact `No map pin`), items list `order-items-<id>` (name × qty, line total), `order-subtotal-<id>`, `order-delivery-fee-<id>`, `order-total-<id>`, `order-payment-<id>`, `order-note-<id>` when present |
| Empty list | `transactions-empty` | `No orders match this view.` when tab or search yields none |
| Error banner | `transactions-error` (`role="alert"`) | storage/invalid-transition error; list refreshes from storage |

Actions by status:
- **Pending**: `order-to-ship-<id>` (button `To Ship`) transitions immediately without a
  confirmation dialog; `order-decline-<id>` (`Decline`) opens a confirm dialog.
- **To Ship**: `order-deliver-<id>` (`Delivered`) opens confirm dialog.
- **Delivered**, **Declined**: no action buttons.

Confirmation dialogs (`Modal`):
- Decline: title `Decline order <id>?`, body notes stock will be restored, `cancel-order-action`,
  `confirm-decline-order`.
- Delivered: title `Mark order <id> as delivered?`, `cancel-order-action`,
  `confirm-deliver-order`.

On confirm: run transition; success updates cards/tab counts/active list; failure shows
`transactions-error` and refreshes from storage. Declined stock restored exactly once (existing
`updateOrderStatus`); customer `/orders` reflects status after refresh.

## US4 Route Optimization (`/dashboard/route`)

Root: `data-testid="route-page"`.

| Element | Test ids | Behavior |
|---------|----------|----------|
| Route list | `route-stops`, checkbox `route-stop-<orderId>` per To Ship order **with** complete map pin (legacy no-pin To Ship orders are excluded) | all checked by default; checkbox labeled with order ID + city; `route-selected-count` text `N of M stops selected` |
| No selection hint | `route-select-hint` | visible when 0 checked: `Select at least one stop to optimize.`; `optimize-route` disabled |
| Optimize button | `optimize-route` (`Optimize Route`) | computes `RoutePlan` for checked stops; disabled at 0 selected |
| Summary | `route-summary` with `route-distance`, `route-optimal-time`, `route-random-time`, `route-minutes-saved`, `route-source`, `route-retry` | Live OSRM shows `OSRM road route` and `Estimated travel time (OSRM)`; cache shows `Cached road route`; offline shows `Offline estimate` and `Estimated travel time (35 km/h)`; Retry is always available after fallback |
| Map | section/container `route-map` (map wrapper); store marker `route-store-marker`; numbered stop markers `route-marker-<orderId>` (badge shows 1..N in visit order; also `data-stop-number="N"`); polyline `route-polyline` (SVG path with `data-testid="route-polyline"`); fits route bounds | map inside renders bundled provinces/cities as light context; path connects store → numbered stops → store; offline |
| Empty state | `route-empty` with text explaining routable orders will appear here and link `route-empty-transactions-link` → `/dashboard/transactions` | shown when no To Ship order has a map pin; no optimize/map/selection rendered |
| Error | `route-error` (`role="alert"`) | invalid transition (e.g. order changed elsewhere) or storage error; refresh routable list |

Stop popup (click a numbered marker): `route-popup` with `route-popup-order` (order ID),
`route-popup-customer`, `route-popup-address`, `route-popup-city` (`City, Province`),
`route-popup-total` (formatted peso), and button `route-mark-delivered-<orderId>`
(`Mark Delivered`). Clicking Mark Delivered opens confirmation `Modal` title
`Mark order <id> as delivered?` with `cancel-order-action` / `confirm-deliver-order`; confirming
updates the order to Delivered, removes it from stops/selection, recalculates the route from the
remaining checked stops (if none remain, shows selection hint/empty map state), refreshes counts;
customer `/orders` reflects Delivered after refresh.

Algorithm/UI rules:
- Route always starts and ends at the store `13.9653472,121.0304496`; no geolocation call or
  permission prompt exists anywhere.
- After a plan exists, any change to checked stops or a successful Mark Delivered recomputes
  the `RoutePlan` automatically for the new selection if at least one stop is checked; the
  Optimize button always recomputes on demand. Initial load shows the selection with no plan
  until Optimize is pressed (per US4 acceptance 3); with 0 checked stops the summary and map
  plan are cleared and the selection hint shows.
- Seeded To Ship routable stops: ORD-0006 (Calamba City), ORD-0007 (Lipa City), ORD-0008
  (Dasmariñas City), ORD-0009 (Antipolo City). All default-selected on initial load.
- Map readiness attribute: map container exposes `data-route-ready="true"` after markers/polyline
  mount (e2e helper).

## US5 Checkout Delivery Pin (`/checkout`)

Existing checkout layout/chrome/test ids stay; delivery details gain the required city field and
pin picker. Flat delivery fee remains ₱50 (`DELIVERY_FEE`).

| Element | Test id | Behavior |
|---------|---------|----------|
| City `<select required>` (label `City`) | `checkout-city` | no option selected initially; placeholder option `Select a city` (`value=""`, disabled); `<optgroup label="Batangas">` etc. with the 20 service cities as options (`value=cityId`, text = city name). Listed beneath Delivery address and before Order note. |
| City/pin error | `checkout-city-error` (`role="alert"`, `id` linked via `aria-describedby` on the select) | messages: no city on submit → `Select a city before placing your order.`; pin outside five provinces → `Delivery point must be inside the service area (Batangas, Cavite, Laguna, Quezon, or Rizal).`; pin inside Region IV-A but not a service city → `Delivery point must be inside one of the listed service cities.` |
| Pin map | `checkout-pin-map` (container), pin marker `checkout-pin-marker`, map summary `checkout-pin-summary` (`City, Province · lat, lng` after valid pin; `No delivery point selected` before city choice) | Leaflet map with bundled province/city polygons and optional OSM tiles; initially fits the five provinces with no pin; after choosing a city, centers on that city's center at zoom ~11–12 and drops the pin at the center; clicking the map or dragging the pin moves it |
| Map state attributes | container `data-pin-lat`, `data-pin-lng`, `data-center-lat`, `data-center-lng`, `data-zoom`, `data-map-ready="true"` | updated on pin/map changes for tests |
| Confirmation | existing `order-confirmation`; adds `confirmation-city` and `confirmation-province` lines (e.g. `Batangas City, Batangas`) | shown with order ID, totals, address |

Pin ↔ dropdown sync:
- Clicking the map or dropping a dragged pin runs point-in-polygon against the bundled GeoJSON:
  - service city → pin moves, dropdown selects that city, error clears, summary updates;
  - non-service Region IV-A municipality or outside region → pin stays where dropped, error
    shows, dropdown keeps last valid selection (or stays empty), Place Order submit is blocked
    until a valid service city pin exists;
  - reselecting a city from the dropdown resets the pin to that city's center and clears the
    error.
- Submitting with no city selected or invalid pin: prevent order creation, show
  `checkout-city-error`, focus the city select; no writes to storage.
- Successful submit passes `{ city, province, latitude, longitude }` to `placeOrder`; order stores
  them; confirmation shows `confirmation-city` / `confirmation-province`.
- Keyboard-only path: Tab to city select, pick a city (default center pin is valid), fill
  phone/address, submit → order placed without touching the map.
- Existing errors remain: `checkout-error` for missing phone/address (plus HTML required),
  unavailable items, storage failure.

## Storage / Data Contract (`src/data/`)

- Collections: `products`, `orders`, `cart`, `session`, reserved `draft:*`; all keys prefixed
  `cec:v1:`.
- `getProducts()` returns normalized products (missing `restockThreshold` → `5`); malformed
  records filtered. If stored products collection is empty, seeds are used as today.
- `getOrders()` returns validated orders (legacy no-location kept as no-pin; malformed discarded);
  sort newest first for Personnel lists.
- New order IDs = max stored `ORD-####` numeric suffix + 1, zero-padded to 4 digits.
- Product writes/delete and order/status writes surface `storage-error` and roll back partial
  multi-key writes; no user-visible partial state.
- Confirmed logout reset restores `products` (12) and `orders` (12) built relative to reset time;
  `cart` emptied; session removed; unrelated origin keys untouched.

## Visual Contract (CAPSTONE fidelity)

- **Personnel**: shared shell from existing `src/styles/capstone/personnel.css` +
  `dashboard.css`: `#003366` header, `#023a4a` sidebar, `#2d8d79` active nav, `#eff2f1` body,
  Inter, white cards with subtle shadow and teal/navy accents. Stat tiles and chart grid follow
  the real GIS dashboard layout; product table + dialog follow the real product module
  (thumbnail, price, stock, threshold, action buttons); transactions use tabs + order cards in
  the real pending/to-ship/delivered/declined pattern; route screen is split list/summary + map
  like `route.php`; Leaflet controls/colors harmonize with the palette.
- **Checkout**: existing customer storefront chrome (`customer.css` dark-blue gradient, Inter,
  `DKAT Store.` navbar) with checkout card layout; city field and map card styled like the
  existing checkout cards; Leaflet map height ~320px with rounded corners; numbered/route markers
  in DKAT navy/teal; error alerts use Bootstrap `.alert-danger`.
- **Assets**: product images in `public/assets/images/products/`; Leaflet CSS from the npm
  package; no CDN or PHP runtime references.
