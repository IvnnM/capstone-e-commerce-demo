# Phase 1 Data Model: Personnel Workspace & Route Optimization Demo

**Feature**: `002-personnel` | **Date**: 2026-12-19

All persistent data lives in browser `localStorage` under the `cec:v1:` prefix (no backend).
Static reference data (the 20 service cities and bundled GeoJSON) is compiled into the app
bundle and is not stored in `localStorage`.

## Entities

### Product (extends existing `src/types/entities.ts`)

| Field | Type | Rules |
|-------|------|-------|
| id | string | slug `kebab-case` of name; unique; collisions get `-2`, `-3`, … |
| name | string | required, trimmed non-empty |
| description | string | string, may be empty |
| price | number | finite, `>= 0` (validation rejects negative/non-numeric) |
| stock | number | integer, `>= 0` |
| restockThreshold | number | integer, `>= 0`; **missing on read normalizes to `5`** |
| image | string | must be one of the 12 bundled preset paths `/assets/images/products/<slug>.png` |

Validation / normalization:
- `parseProduct(raw)`: required fields valid (non-empty `id`/`name`, string `description`/`image`,
  finite non-negative `price`, non-negative integer `stock`); `restockThreshold` missing →
  `5`; `restockThreshold` present but not a non-negative integer → record discarded.
- Save validation produces field-associated messages: empty name, price not a number or `< 0`,
  stock or threshold non-integer or `< 0`, unknown/missing image.
- Status derived (not stored):
  - `stock === 0` → **Out of stock**
  - `0 < stock <= restockThreshold` → **Low stock**
  - otherwise → **In stock**

Product operations (`src/data/products.ts`): `getProducts()`, `createProduct(input)`,
`updateProduct(id, input)`, `deleteProduct(id)`. Results are discriminated unions
`{ ok: true, ... } | { ok: false, reason: 'validation' | 'not-found' | 'storage-error', errors? }`.
Delete writes products, then prunes the same product from `cec:v1:cart`; if the cart write fails,
the previous products list is restored and a storage error returned. Existing orders keep their
item snapshots untouched.

### Order (extends existing `src/types/entities.ts`)

| Field | Type | Rules |
|-------|------|-------|
| id | string | `ORD-####`; new ID = max numeric suffix of stored IDs + 1 (`ORD-0013` after 12 seeds) |
| customerName, customerEmail, phone, address, note | string | required as today (trimmed where applicable) |
| paymentMethod | `'Cash on Delivery' \| 'GCash'` | as today |
| items | OrderItem[] | snapshots: productId, name, image, unitPrice, quantity (>0), lineTotal |
| subtotal, deliveryFee, total | number | deliveryFee flat `50`; total = subtotal + deliveryFee |
| status | `'Pending' \| 'To Ship' \| 'Delivered' \| 'Declined'` | state machine below |
| createdAt | string (ISO-8601) | date used by charts/search/order sort |
| city | string \| undefined | service city display name for orders placed with a pin |
| province | string \| undefined | one of `Batangas`, `Cavite`, `Laguna`, `Quezon`, `Rizal` |
| latitude | number \| undefined | finite, valid latitude |
| longitude | number \| undefined | finite, valid longitude |

Location normalization:
- Orders placed from now on always persist all four location fields, using the checked service
  city and pin coordinates.
- Legacy/missing location: if `city`, `province`, `latitude`, or `longitude` is absent → order is
  kept and treated as **No map pin** (`hasMapPin(order) === false`), excluded from route
  optimization, shown as `No map pin` in Transactions. If some are present but invalid types/NaN,
  the location fields are dropped (treated as No map pin) rather than crashing; the rest of a
  valid order is still kept.
- Payment/seed orders with customer emails other than the demo account do not appear in the Demo
  Customer's `/orders` unless they share that email.

Order state machine (unchanged, enforced in `updateOrderStatus`):

```text
Pending ──► To Ship ──► Delivered
   │
   └──────► Declined   (restores each ordered product's stock exactly once)
Delivered, Declined: terminal (no actions offered)
```

- Decline restores quantities onto existing products only (deleted products are skipped).
- Invalid transition → `invalid-transition`; missing order → `not-found`; storage failure → roll
  back orders and products writes, return `storage-error`.
- Mark Delivered from Transactions or the Route map popup uses the same `updateOrderStatus`.

### ServiceCity (static reference data in `src/data/cities.ts`)

| Field | Type | Notes |
|-------|------|-------|
| id | string | slug, e.g. `batangas-city`, `dasmarinas-city`, `binan-city` |
| name | string | display name, e.g. `Batangas City`, `Dasmariñas City`, `Biñan City` |
| province | `'Batangas' \| 'Cavite' \| 'Laguna' \| 'Quezon' \| 'Rizal'` | |
| latitude, longitude | number | representative interior point of the city polygon (guaranteed inside) |
| geojsonName | string | exact `MUNICIPALI` value in bundled GeoJSON (alias to match polygons) |

The 20 service cities (grouped by province in checkout `<optgroup>`):

| Province | Cities (CAPSTONE GeoJSON `MUNICIPALI` in parentheses) |
|----------|--------------------------------------------------------|
| Batangas | Batangas City (`BATANGAS CITY`), Lipa City (`LIPA CITY`), Tanauan City (`CITY OF TANAUAN`), Nasugbu (`NASUGBU`) |
| Cavite | Dasmariñas City (`CITY OF DASMARIAS`), Imus City (`IMUS CITY`), Tagaytay City (`TAGAYTAY CITY`), Kawit (`KAWIT`) |
| Laguna | Calamba City (`CITY OF CALAMBA`), Santa Rosa City (`CITY OF SANTA ROSA`), Biñan City (`CITY OF BIAN`), San Pablo City (`SAN PABLO CITY`) |
| Quezon | Lucena City (`LUCENA CITY`), Tayabas City (`CITY OF TAYABAS`), Lucban (`LUCBAN`), Atimonan (`ATIMONAN`) |
| Rizal | Antipolo City (`CITY OF ANTIPOLO`), Cainta (`CAINTA`), Taytay (`TAYTAY`), Tanay (`TANAY`) |

Static helpers: `SERVICE_CITIES`, `PROVINCES`, `CITY_BY_ID`, `citiesByProvince()`, and
`findServiceCityByGeojson(province, geojsonName)`.

### Bundled geography (`src/data/geo/*.json`, `src/data/geo.ts`)

- Source: `..\CAPSTONE\predictive\geojsonData\{BATANGAS,CAVITE,LAGUNA,QUEZON,RIZAL}.geojson`
  (228 features total, 142 unique municipalities; properties include `MUNICIPALI`, `PROVINCE`).
- Normalized copy: FeatureCollection of features with `properties: { id, name, province }` and
  geometry coordinates rounded to 5 decimals; stored as `batangas.json`, `cavite.json`,
  `laguna.json`, `quezon.json`, `rizal.json`; loaded via dynamic `import()` per province.
- Helpers (pure, no Leaflet): `loadProvince(name)`, `loadAllProvinces()`,
  `pointInPolygon(lat, lng, geometry)`, `findMunicipalityAt(lat, lng)` → `{ name, province,
  isServiceCity, serviceCityId? } | null` (null = outside Region IV-A).

### RoutePlan (ephemeral, built by `src/data/route.ts`)

| Field | Type | Notes |
|-------|------|-------|
| stops | RouteStop[] | selected To Ship orders with a map pin, in selection/order-ID order |
| visitOrder | RouteStop[] | nearest-neighbor visit sequence from the store (1..N) |
| legs | RouteLeg[] | `{ from, to, distanceKm }` for store→…→store |
| totalDistanceKm | number | sum of legs (1 decimal display) |
| optimalMinutes | number | `totalDistanceKm / 35 * 60` |
| randomMinutes | number | OSRM road duration for a deterministic random permutation, or offline 35 km/h fallback |
| minutesSaved | number | `max(0, round1(randomMinutes - optimalMinutes))` |
| geometry | GeoPoint[] | OSRM road GeoJSON coordinates, cached simplified road geometry, or offline straight-line points |
| snapDistances | Record<string, number> | OSRM nearest-road distance for store and each stop, meters |
| source | `osrm \| cache \| offline` | live road route, cached road route, or clearly labeled fallback estimate |

`RouteStop = { orderId, customerName, address, city, province, latitude, longitude, total }`.

Constants: `STORE_LOCATION = { latitude: 13.9653472, longitude: 121.0304496 }`,
`AVERAGE_SPEED_KMH = 35`, `DELIVERY_FEE = 50` (existing).

Algorithm contract:
- `haversineKm(a, b)` great-circle distance in km.
- Weighted complete graph nodes: store + 20 service cities; edge weight = haversine km.
- `dijkstra(graph, startId, endId)` → `{ distanceKm, path }`.
- Selection order/visit order: start at store; repeatedly choose unvisited stop with smallest
  Dijkstra distance from current position (tie → lowest order ID); finish by returning to store.
- Route stop distance endpoints use the stop's coordinates when outside the service-city node set,
  otherwise the matching city node; single selected stop produces `store → stop → store`.
- Random route: deterministic shuffle of the same selected stops seeded from sorted order IDs,
  store at both ends. With 1 stop both routes are equal and saved = 0.
- `RoutePlan` is not persisted.

`RouteSelection` (UI state): `selectedIds: string[]` (default = all routable To Ship orders);
hidden/unroutable orders (no pin or not To Ship) never appear in the route list.

### Dashboard analytics (`src/data/analytics.ts`)

Pure functions deriving everything from `orders` + `products` + `now`:

- **Total Transactions** = count of all stored orders (all statuses).
- **Total Revenue** = sum of `order.total` for non-`Declined` orders.
- **Pending Orders / To Ship / Delivered** = counts by status.
- **Sales trend** = 12 buckets for the trailing 12 calendar months ending in the current month
  (oldest → newest), summing `total` of non-Declined orders whose `createdAt` falls in each
  month; bucket label e.g. `Jan`, `Feb` (year disambiguation optional tooltip).
- **Revenue by province** = fixed order Batangas, Cavite, Laguna, Quezon, Rizal; sum non-Declined
  order totals per province (0 for provinces without orders), plus percentage share of total.
- **Top products** = group non-Declined order items by `productId/name`, sum quantity (units) and
  `lineTotal` (revenue); sort units desc, revenue desc, name asc; take top 5.
- **Low stock** = products with `stock <= restockThreshold` (`stock === 0` included), sorted stock
  asc then name asc; each row shows stock and threshold.
- **City revenue** (map): per bundled municipality name+province, sum non-Declined `total`, count
  orders, and top product (units desc, revenue desc, name asc, null when no orders). Non-service
  municipalities appear with 0 orders and ₱0 so every polygon gets a popup.
- **Empty data**: no orders → cards zero, charts render explicit no-data notes, map polygons use
  neutral fill with zero popups.

### Initial Demo Data (`src/data/seed.ts`)

Seed collection keys: `cec:v1:products` (12 records) and `cec:v1:orders` (12 records).
`ensureSeedData()` writes each missing collection once. `reseedInitialData()` writes fresh copies
of both (orders rebuilt from the reset time). Demo accounts remain static in `src/auth/roles.ts`.

#### 12 seeded products

| # | id | Name | Price | Stock | Threshold | Status | Image path |
|---|----|------|-------|-------|-----------|--------|------------|
| 1 | `dry-acid-5kg` | Dry Acid 5kg | 350 | 20 | 5 | In stock | `/assets/images/products/dry-acid-5kg.png` |
| 2 | `fujichlon` | Fuji Chlon 70% | 1200 | 15 | 5 | In stock | `/assets/images/products/fujichlon.png` |
| 3 | `dicalite` | Dicalite | 450 | 18 | 5 | In stock | `/assets/images/products/dicalite.png` |
| 4 | `muriatic-acid` | Muriatic Acid | 180 | 25 | 5 | In stock | `/assets/images/products/muriatic-acid.png` |
| 5 | `neo-chlor` | Neo-Chlor | 480 | 16 | 5 | In stock | `/assets/images/products/neo-chlor.png` |
| 6 | `algae-off` | Algae Off | 320 | 12 | 5 | In stock | `/assets/images/products/algae-off.png` |
| 7 | `dry-acid-25kg` | Dry Acid 25kg | 1150 | 8 | 5 | In stock | `/assets/images/products/dry-acid-25kg.png` |
| 8 | `dadi-de-powder` | Dadi De Powder | 380 | 14 | 5 | In stock | `/assets/images/products/dadi-de-powder.png` |
| 9 | `leaf-scoop` | Leaf Scoop | 350 | 4 | 5 | **Low stock** | `/assets/images/products/leaf-scoop.png` |
| 10 | `telescopic-handle` | Telescopic Handle | 750 | 6 | 5 | In stock | `/assets/images/products/telescopic-handle.png` |
| 11 | `vacuum-head` | Vacuum Head | 550 | 3 | 5 | **Low stock** | `/assets/images/products/vacuum-head.png` |
| 12 | `filter-parts` | Filter Parts | 420 | 0 | 5 | **Out of stock** | `/assets/images/products/filter-parts.png` |

New images #7–#12 are copied from
`..\CAPSTONE\modules\inventory_management_system\product\uploads\` (`dry acid 25kg.png`,
`dadi de powder.png`, `leaf scoop.png`, `telescopic handle.png`, `vacuum head.png`, `filter.png`)
to the slug paths above. These 12 images are the preset choices in the product form.

#### 12 seeded orders

`buildSeedOrders(now)` computes `createdAt` relative to `now` (months 11…1 use day 10 of that
month at 10:00 local; the two current-month orders use `now − 12 days` and `now − 2 days`) so the
trailing 12-month chart is always populated. All orders have `deliveryFee: 50`; items use seeded
product prices; all carry city/province/latitude/longitude of their service city.

| ID | Months ago | Status | Customer (email) | City, Province | Items (qty) | Subtotal | Total |
|----|-----------|--------|------------------|----------------|-------------|----------|-------|
| ORD-0001 | 11 | Delivered | Maria Santos (maria.santos@example.com) | Batangas City, Batangas | dry-acid-5kg ×2, algae-off ×1 | 1020 | 1070 |
| ORD-0002 | 10 | Declined | Jose Ramirez (jose.ramirez@example.com) | Nasugbu, Batangas | muriatic-acid ×3, neo-chlor ×1 | 1020 | 1070 |
| ORD-0003 | 9 | Delivered | Andrea Cruz (andrea.cruz@example.com) | Tagaytay City, Cavite | fujichlon ×1, dicalite ×1 | 1650 | 1700 |
| ORD-0004 | 8 | Delivered | Ramon Dela Peña (ramon.delapena@example.com) | Lucena City, Quezon | dry-acid-25kg ×1, dadi-de-powder ×2 | 1910 | 1960 |
| ORD-0005 | 6 | Declined | Grace Lim (grace.lim@example.com) | Taytay, Rizal | leaf-scoop ×1, vacuum-head ×1 | 900 | 950 |
| ORD-0006 | 5 | To Ship | Mark Bautista (mark.bautista@example.com) | Calamba City, Laguna | neo-chlor ×2, dicalite ×1 | 1410 | 1460 |
| ORD-0007 | 4 | To Ship | Liza Mendoza (liza.mendoza@example.com) | Lipa City, Batangas | fujichlon ×1, algae-off ×2 | 1840 | 1890 |
| ORD-0008 | 3 | To Ship | Paolo Reyes (paolo.reyes@example.com) | Dasmariñas City, Cavite | telescopic-handle ×1, leaf-scoop ×1, muriatic-acid ×1 | 1280 | 1330 |
| ORD-0009 | 2 | To Ship | Sofia Villanueva (sofia.villanueva@example.com) | Antipolo City, Rizal | dry-acid-5kg ×1, dadi-de-powder ×1, vacuum-head ×1 | 1280 | 1330 |
| ORD-0010 | 1 | Pending | Daniel Ocampo (daniel.ocampo@example.com) | Lucban, Quezon | dicalite ×2 | 900 | 950 |
| ORD-0011 | 12 days ago | Pending | Nicole Ramos (nicole.ramos@example.com) | Imus City, Cavite | neo-chlor ×1, muriatic-acid ×2 | 840 | 890 |
| ORD-0012 | 2 days ago | Pending | Kevin Aquino (kevin.aquino@example.com) | Santa Rosa City, Laguna | fujichlon ×1, dadi-de-powder ×1 | 1580 | 1630 |

Counts/status totals: 12 transactions; revenue excluding Declined = **₱14,210**; Pending 3,
To Ship 4, Delivered 3, Declined 2. Province revenue: Batangas 2960, Cavite 3920, Laguna 3090,
Quezon 2910, Rizal 1330. Top product units (non-Declined): Dicalite 4, Dadi De Powder 4,
Fuji Chlon 70% 3, Neo-Chlor 3, Dry Acid 5kg 3. Low stock: Vacuum Head (3/5), Leaf Scoop (4/5),
Filter Parts (0/5). To Ship routable stops (4): ORD-0006 Calamba City, ORD-0007 Lipa City,
ORD-0008 Dasmariñas City, ORD-0009 Antipolo City. Seeded order emails are not the demo customer
email, so the Demo Customer's `/orders` starts empty.

Each seed order also has a realistic phone (`0917…`–`0928…`), street address, optional note, and
payment method alternating Cash on Delivery/GCash.

## State Transitions

### Order lifecycle

```text
[Pending] --To Ship--> [To Ship] --Delivered--> [Delivered]
    |
    +--Decline (confirm)--> [Declined]  (stock restored once; no further actions)
```

- Mark Delivered (Transactions or route popup) requires confirmation in the UI, then calls the
  shared transition; route stops recompute from remaining To Ship orders.
- Stale/invalid transitions show an inline error and leave storage unchanged.

### Checkout pin state

```text
[no city / no pin] --choose city--> [city selected, pin at center]
        |                                   |
        |                                   +--click/drag inside service city--> [pin moved, city synced]
        |                                   +--click/drag inside non-service polygon--> [blocked: out-of-service error]
        |                                   +--click/drag outside 5 provinces--> [blocked: out-of-region error]
        |                                   +--submit--> order saved with city/province/lat/lng
        +--submit without city--> blocked, inline error
```

- Flat ₱50 delivery fee always; changing city/pin never changes totals.
- Out-of-area pin blocks placement; dropdown reselect clears error and restores center pin.

### Product lifecycle

```text
[create form] --valid--> product saved (unique slug id) --> appears in Products, Shop, Dashboard
[existing row] --edit--> save updates all fields --> Shop/Dashboard reflect
[row] --delete + confirm--> removed from products & cart; orders keep snapshots
```

## Storage Layout

| Key | Value | Owner / notes |
|-----|-------|---------------|
| `cec:v1:session` | session JSON | `src/data/db.ts` (unchanged) |
| `cec:v1:products` | Product[] JSON | 12 seeded; normalized on read (threshold → 5 if missing) |
| `cec:v1:orders` | Order[] JSON | 12 seeded; live orders appended; IDs from max suffix + 1 |
| `cec:v1:cart` | CartItem[] JSON | existing; pruned when a product is deleted |
| `cec:v1:draft:<key>` | draft JSON | reserved (existing `drafts.ts`) |
| anything else | untouched | not owned by the demo |

Migration/normalization on read:
- Legacy product records lacking `restockThreshold` are read with threshold `5`.
- Legacy order records lacking location fields read as No map pin, never crash charts/tables/maps.
- Malformed JSON / non-array collection → treated as empty (existing `getCollection`); malformed
  individual records filtered out by validators.
- Confirmed logout reset: `clearAllData()` removes every `cec:v1:` key, then
  `reseedInitialData()` writes 12 fresh products and 12 freshly dated orders; session cleared;
  redirect `/login`.
