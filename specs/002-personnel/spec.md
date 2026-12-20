# Feature Specification: Personnel Workspace & Route Optimization Demo

**Feature Branch**: `002-personnel`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "Personnel role demo based on the real CAPSTONE project: dashboard overview with stats, charts, and a revenue map; product and inventory management; transaction management; Leaflet route optimization; and a customer checkout delivery pin. Frontend-only, localStorage, keeping the real DKAT design."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Personnel dashboard overview (Priority: P1)

Personnel signs in and lands on `/dashboard`, where they see the state of the business at a glance: transaction and revenue totals, pending and to-ship counts, a sales trend, revenue by province, top-selling products, low-stock items, and a revenue map of the five Region IV-A provinces. The dashboard reads the same orders and products the rest of the demo uses, so customer activity and personnel work are reflected immediately.

**Why this priority**: The dashboard is the personnel landing screen and the first thing a demo audience sees. Without it, the workspace has no overview and the rest of the modules are reachable only by direct address.

**Independent Test**: Sign in as Personnel with seeded data. Confirm the five stat cards, sales trend, revenue-by-province chart, top products, low-stock table, and revenue map all show values derived from the seeded orders. Place an order as Customer, return as Personnel, and confirm the counts and charts update.

**Acceptance Scenarios**:

1. **Given** a signed-in Personnel user opens `/dashboard`, **When** the page loads, **Then** they see five stat cards — Total Transactions, Total Revenue, Pending Orders, To Ship, and Delivered — each showing a count computed from the stored orders, and Total Revenue excluding Declined orders.
2. **Given** the dashboard is shown, **When** the Personnel user activates the Pending Orders, To Ship, or Delivered card, **Then** they are taken to the Transactions screen with the matching tab active.
3. **Given** stored orders exist, **When** the sales trend chart renders, **Then** it shows monthly revenue for the last 12 months from non-Declined orders, with a readable axis and a no-data message when no orders exist.
4. **Given** stored orders exist, **When** the revenue-by-province chart renders, **Then** each of the five provinces (Batangas, Cavite, Laguna, Quezon, Rizal) is shown with its revenue share and amount, and provinces with no orders show zero.
5. **Given** stored orders exist, **When** the top-products chart renders, **Then** it lists the five products with the highest units sold, with units and revenue per product.
6. **Given** products exist, **When** the low-stock table renders, **Then** it lists every product whose stock is at or below its restock threshold, with current stock and threshold, and shows an empty state when none qualify.
7. **Given** the revenue map is shown, **When** it loads, **Then** it displays the five provinces, colors each city by its revenue, shows a legend, and opens a popup on click with the city, province, order count, revenue, and top product.
8. **Given** no orders exist, **When** the dashboard loads, **Then** all cards show zero, charts show explicit no-data states, and the map renders with neutral city colors and no errors.
9. **Given** the dashboard is shown, **When** the Personnel user compares it with the real CAPSTONE personnel overview, **Then** the header, sidebar, colors, typography, cards, and section layout match the real design.

---

### User Story 2 - Product and inventory management (Priority: P1)

Personnel opens Products to manage the catalog: browse all products, search, filter by stock status, create a product, edit price or stock, adjust the restock threshold, choose a bundled image, and delete a product. Every change is visible in the customer shop.

**Why this priority**: The catalog is the source of truth for both the shop and the low-stock dashboard. Without product management, the personnel demo cannot show inventory work.

**Independent Test**: Sign in as Personnel, create a product with a name, price, stock, threshold, and preset image, then open the customer shop and confirm the product appears. Edit its price, confirm the shop shows the new price. Delete it, confirm it disappears from the shop and the cart.

**Acceptance Scenarios**:

1. **Given** a signed-in Personnel user opens `/dashboard/products`, **When** the page loads, **Then** they see every product with image, name, price, stock, restock threshold, and a status badge (In stock, Low stock, or Out of stock).
2. **Given** the product list is shown, **When** the Personnel user types in the search field or selects a status filter, **Then** the list filters by name and status without a page reload.
3. **Given** the create form is open, **When** the Personnel user submits a valid name, description, price, stock, restock threshold, and preset image, **Then** the product is saved, appears in the list, and is visible in the customer shop.
4. **Given** the create or edit form is open, **When** the Personnel user submits an empty name, a negative price, a non-integer or negative stock or threshold, or no image, **Then** the form is rejected with a clear message and nothing is saved.
5. **Given** the edit form is open for an existing product, **When** the Personnel user changes the price, stock, threshold, description, or image and saves, **Then** the list and the customer shop show the new values, and the dashboard low-stock table reflects the new stock.
6. **Given** a product is being edited, **When** the Personnel user cancels, **Then** no stored value changes.
7. **Given** a product is listed, **When** the Personnel user activates Delete and confirms, **Then** the product is removed from the catalog, removed from the customer cart, and no longer appears in the shop; existing orders keep their saved item snapshots.
8. **Given** a product has stock 0, **When** the customer shop renders it, **Then** it shows Out of stock and cannot be added to the cart.
9. **Given** storage is unavailable or full, **When** the Personnel user saves or deletes a product, **Then** a clear error is shown and the stored catalog is left unchanged.
10. **Given** the Products screen is shown, **When** it is compared with the real CAPSTONE product module, **Then** the table, form fields, and personnel chrome match the real design closely enough for a side-by-side demo.

---

### User Story 3 - Transaction management (Priority: P1)

Personnel opens Transactions to process customer orders through the existing lifecycle: review Pending orders, accept them for delivery or decline them, and mark To Ship orders as Delivered. Tabs, counts, and order details make the queue readable, and every change is visible to the customer on their orders page.

**Why this priority**: Fulfillment is the core personnel job and the other half of the customer checkout loop. The current single queue moves here and becomes the full transaction workspace.

**Independent Test**: Place an order as Customer, sign in as Personnel, open Transactions, accept the order, mark it Delivered, then return to the customer orders page and confirm the status is Delivered.

**Acceptance Scenarios**:

1. **Given** a signed-in Personnel user opens `/dashboard/transactions`, **When** the page loads, **Then** they see tabs Pending, To Ship, Delivered, and Declined, each with a count, and the Pending tab is active by default.
2. **Given** the Transactions screen is shown, **When** an order is listed, **Then** it shows the order ID, date, customer name, email, phone, address, city and province when present, items with quantities and line totals, subtotal, delivery fee, total, payment method, note, and status.
3. **Given** a Pending order, **When** the Personnel user activates To Ship, **Then** the order status becomes To Ship, the Pending and To Ship counts update, and the customer orders page shows To Ship.
4. **Given** a Pending order, **When** the Personnel user activates Decline and confirms, **Then** the order status becomes Declined, its stock is restored exactly once, the counts update, and the customer orders page shows Declined.
5. **Given** a To Ship order, **When** the Personnel user activates Delivered and confirms, **Then** the order status becomes Delivered, the counts update, and the customer orders page shows Delivered.
6. **Given** a Delivered or Declined order, **When** it is shown, **Then** no further status action is offered.
7. **Given** the Transactions screen is shown, **When** the Personnel user types an order ID, customer name, or email in the search field, **Then** the active tab filters to matching orders and shows a clear empty state when none match.
8. **Given** an order has no saved map location, **When** it is listed, **Then** it is labeled No map pin and is excluded from route optimization.
9. **Given** storage is unavailable or full, **When** the Personnel user changes an order status, **Then** a clear error is shown and neither the order nor product stock is partially changed.
10. **Given** the Transactions screen is shown, **When** it is compared with the real CAPSTONE personnel transaction pages, **Then** the tab layout, order cards, and status actions match the real design closely enough for a side-by-side demo.

---

### User Story 4 - Route optimization with an interactive map (Priority: P2)

Personnel opens Route Optimization to plan deliveries for To Ship orders. They select the orders to visit, the system computes the shortest visit order from the store and back, and the map draws numbered stops and the path. The summary compares the optimized route with a random route so the time saved is visible. Personnel can open a stop and mark that delivery complete.

**Why this priority**: Route optimization is a headline capability of the real capstone. It depends on the transaction workflow and delivery coordinates, so it follows the P1 modules.

**Independent Test**: With at least three To Ship orders that have map locations, open Route Optimization, confirm all are selected, optimize, and verify the numbered stops and polyline. Open one stop, mark it Delivered, and confirm the order moves to Delivered and the route recalculates.

**Acceptance Scenarios**:

1. **Given** a signed-in Personnel user opens `/dashboard/route`, **When** the page loads, **Then** they see every To Ship order that has a map location, each with a checkbox selected by default, and a selected-stop count.
2. **Given** the route list is shown, **When** the Personnel user clears every checkbox, **Then** the Optimize button is disabled and a message asks for at least one stop.
3. **Given** one or more stops are selected, **When** the Personnel user activates Optimize, **Then** the system computes a visit order that starts at the store, visits each selected stop once, and returns to the store.
4. **Given** the route is computed, **When** the map renders, **Then** the store is marked, each stop is numbered in visit order, the path connects the stops in order, and the map fits the whole route.
5. **Given** the route is computed, **When** the summary renders, **Then** it shows total distance, estimated travel time at 35 km/h, the random-route time for the same stops, and the minutes saved.
6. **Given** a stop marker is open, **When** the Personnel user views its popup, **Then** it shows the order ID, customer, address, city, total, and a Mark Delivered action.
7. **Given** the Personnel user activates Mark Delivered and confirms, **Then** the order becomes Delivered, the stop disappears from the route, the remaining route recalculates, and the customer orders page shows Delivered.
8. **Given** there are no To Ship orders with a map location, **When** the route screen loads, **Then** it shows an empty state explaining that routable orders will appear here and links to Transactions.
9. **Given** the route screen is used, **When** the browser denies geolocation or no geolocation is available, **Then** the screen still works because the route always starts and ends at the store.
10. **Given** the route screen loads with no network connection, **When** the map renders, **Then** the bundled province and city boundaries, markers, and path still display; online tiles are optional.
11. **Given** up to 12 selected stops, **When** Optimize is activated, **Then** the route is computed and drawn in under one second on a standard desktop browser.

---

### User Story 5 - Delivery pin at checkout (Priority: P2)

A Customer at checkout chooses their city and places a pin on the map for the exact delivery point. The order saves the city, province, and coordinates so personnel can route it. The city dropdown works on its own for keyboard users, and the pin defaults to the city center.

**Why this priority**: Route optimization needs coordinates for new orders. The seeded orders provide coordinates, so this story can follow the route screen, but without it live customer orders cannot be routed.

**Independent Test**: As Customer, add a product, open checkout, choose a city, confirm the pin appears at the city center, drag the pin to another city, confirm the dropdown updates, place the order, and verify the confirmation shows the city and province and the Personnel route screen includes the order.

**Acceptance Scenarios**:

1. **Given** a Customer is on `/checkout`, **When** the page loads, **Then** they see a required City dropdown grouped by province (Batangas, Cavite, Laguna, Quezon, Rizal) and a map area for the delivery pin.
2. **Given** no city is chosen, **When** the Customer opens the dropdown, **Then** no city is preselected and the Place Order action stays blocked with a clear message.
3. **Given** the Customer chooses a city, **When** the selection is made, **Then** the map centers on that city and a pin appears at its center.
4. **Given** a pin is placed, **When** the Customer clicks elsewhere on the map or drags the pin, **Then** the pin moves and, if it lands inside another city, the City dropdown updates to that city.
5. **Given** the pin is outside the five provinces, **When** the Customer tries to place the order, **Then** an inline error explains that the delivery point must be inside the service area and no order is created.
6. **Given** a valid city and pin, **When** the Customer submits with a phone number and address, **Then** the order stores the city, province, latitude, and longitude, and the confirmation shows the city and province.
7. **Given** the checkout summary is shown, **When** the order total is calculated, **Then** the delivery fee remains a flat ₱50 regardless of city or pin.
8. **Given** the checkout page loads with no network connection, **When** the map renders, **Then** the bundled city boundaries and pin still display; online tiles are optional.
9. **Given** a keyboard-only Customer, **When** they choose a city and leave the default pin, **Then** they can complete the order without touching the map.
10. **Given** the checkout page is shown, **When** it is compared with the real CAPSTONE checkout, **Then** the customer chrome and form styling match the real design.

---

### Edge Cases

- Stored order has no city or coordinates (created before this slice) → shown as No map pin, excluded from route optimization, never crashes the dashboard or transactions.
- Stored product has no restock threshold → normalized to the default threshold (5) on read.
- Product deleted while it is in the customer cart → removed from the cart; shop and checkout do not render a broken line.
- Product stock reduced below an existing cart quantity → checkout rejects the order with the existing unavailable-items message; cart is not silently changed.
- Duplicate product name → a unique product ID is generated; both products remain valid.
- Route with a single selected stop → route is store → stop → store, with the same summary format.
- Two orders share the same city or coordinates → both remain separate stops and both appear in the list; overlapping markers are acceptable for the demo.
- Mark Delivered from the route popup while the order is no longer To Ship (for example, changed in another tab) → the action is rejected with a clear message and the route refreshes.
- Checkout pin dragged outside the region → inline error, Place Order blocked, previously saved order data untouched.
- Map tiles unavailable → bundled boundaries, markers, popups, and path still render; no error dialog.
- Storage unavailable or full during product save, status change, or order placement → clear error, no partial write, app does not crash.
- Logout and reset while on any personnel screen → all demo data is wiped and reseeded, session cleared, and the user returns to `/login` exactly as in the login slice.
- Direct address access: Customer requesting `/dashboard/*` is redirected to `/shop`; signed-out visitors are redirected to `/login`; the new personnel routes follow the same guards.

## Requirements *(mandatory)*

### Functional Requirements

**Dashboard**

- **FR-001**: System MUST provide a Personnel-only dashboard at `/dashboard` with five stat cards: Total Transactions, Total Revenue, Pending Orders, To Ship, and Delivered. Counts MUST be computed from stored orders, and Total Revenue MUST exclude Declined orders.
- **FR-002**: The Pending Orders, To Ship, and Delivered cards MUST link to `/dashboard/transactions` with the matching tab active.
- **FR-003**: The dashboard MUST show a sales trend chart of monthly revenue for the last 12 months from non-Declined orders, with explicit no-data states.
- **FR-004**: The dashboard MUST show revenue by province for Batangas, Cavite, Laguna, Quezon, and Rizal, including provinces with zero revenue.
- **FR-005**: The dashboard MUST show the top five products by units sold, with units and revenue per product.
- **FR-006**: The dashboard MUST show a low-stock table listing every product whose stock is at or below its restock threshold, with current stock and threshold, and an empty state when none qualify.
- **FR-007**: The dashboard MUST show an interactive revenue map of the five provinces: cities colored by revenue, a legend, hover highlight, zoom and pan, and a popup with city, province, order count, revenue, and top product.
- **FR-008**: The map MUST render from bundled boundary data with no network connection; online map tiles MAY enhance it when available.
- **FR-009**: Every dashboard section MUST keep the real CAPSTONE personnel header, sidebar, colors, typography, and card layout.

**Products and inventory**

- **FR-010**: System MUST provide a Personnel-only Products screen at `/dashboard/products` listing every product with image, name, price, stock, restock threshold, and status (In stock, Low stock, Out of stock).
- **FR-011**: The product list MUST support search by name and filtering by stock status without a page reload.
- **FR-012**: Personnel MUST be able to create a product with name, description, price, stock, restock threshold, and one bundled preset image. The system MUST generate a unique product ID.
- **FR-013**: Personnel MUST be able to edit every product field and cancel without saving.
- **FR-014**: Personnel MUST be able to delete a product after confirmation. Deleting MUST remove it from the catalog and the customer cart, while existing orders keep their saved item snapshots.
- **FR-015**: Product validation MUST reject an empty name, a negative or non-numeric price, a non-integer or negative stock, a non-integer or negative threshold, and a missing image, with field-associated messages.
- **FR-016**: Product changes MUST be visible in the customer shop and dashboard low-stock table on the next render.
- **FR-017**: A product with stock 0 MUST show Out of stock in the shop and MUST NOT be addable to the cart.
- **FR-018**: Storage failures MUST leave the stored catalog unchanged and show a clear error.
- **FR-019**: Categories are out of scope; the catalog stays flat.

**Transactions**

- **FR-020**: System MUST provide a Personnel-only Transactions screen at `/dashboard/transactions` with tabs Pending, To Ship, Delivered, and Declined, each with a live count; Pending is active by default.
- **FR-021**: Each order MUST show order ID, date, customer name, email, phone, address, city and province when present, items with quantities and line totals, subtotal, delivery fee, total, payment method, note, and status.
- **FR-022**: Pending orders MUST offer To Ship and Decline actions; To Ship orders MUST offer Delivered. Decline and Delivered MUST require confirmation.
- **FR-023**: Status changes MUST persist, update tab counts, and be reflected on the customer orders page after a refresh.
- **FR-024**: Declining a Pending order MUST restore its stock exactly once; Delivered and Declined orders MUST offer no further status action.
- **FR-025**: The screen MUST support search by order ID, customer name, or email within the active tab, with an empty state when nothing matches.
- **FR-026**: Orders without a saved map location MUST be labeled No map pin and excluded from route optimization.
- **FR-027**: Storage failures MUST leave both the order and product stock unchanged and show a clear error.

**Route optimization**

- **FR-028**: System MUST provide a Personnel-only Route Optimization screen at `/dashboard/route` listing every To Ship order with a map location, each with a checkbox selected by default, and a selected-stop count.
- **FR-029**: The Optimize action MUST be disabled when no stop is selected and MUST compute a visit order that starts at the store, visits each selected stop once, and returns to the store.
- **FR-030**: The route MUST optimize using OSRM road distances/durations when online, with `/table` matrix inputs and `/route` road geometry; the summary MUST show road distance, OSRM optimal/random time, and minutes saved. It MUST fall back to the matching cached road route or a clearly labeled offline straight-line 35 km/h estimate with Retry.
- **FR-031**: The map MUST mark the store, number each stop in visit order, draw the path, fit the whole route, and open a popup with order ID, customer, address, city, total, and Mark Delivered.
- **FR-032**: Mark Delivered MUST require confirmation, update the order to Delivered, remove the stop, recalculate the remaining route, and be reflected on the customer orders page.
- **FR-033**: The screen MUST show an empty state with a link to Transactions when no To Ship order has a map location.
- **FR-034**: The route MUST always start and end at the store; the screen MUST NOT require geolocation.
- **FR-035**: Bundled map boundaries, markers, and a cached or offline-estimate path MUST render with no network connection; online tiles and OSRM roads are optional enhancements.
- **FR-036**: A cached or fallback route of up to 12 stops MUST be computed and drawn in under one second; live OSRM route completion SHOULD not block the interactive screen.

**Checkout delivery pin**

- **FR-037**: Checkout MUST include a required City dropdown grouped by province (Batangas, Cavite, Laguna, Quezon, Rizal), with no city preselected, and an interactive map for the delivery pin.
- **FR-038**: Choosing a city MUST center the map on that city and place the pin at its center; changing the city MUST move the pin.
- **FR-039**: Clicking the map or dragging the pin MUST move the pin, and landing inside another city MUST update the City dropdown to that city.
- **FR-040**: A pin outside the five provinces MUST block order placement with a field-associated error and MUST NOT create an order.
- **FR-041**: Phone number and delivery address MUST remain required, and the delivery fee MUST remain a flat ₱50.
- **FR-042**: A placed order MUST store city, province, latitude, and longitude, and the confirmation MUST show the city and province.
- **FR-043**: The map MUST render with no network connection; online tiles are optional.
- **FR-044**: A keyboard-only Customer MUST be able to complete checkout by choosing a city and keeping the default pin, without interacting with the map.
- **FR-045**: Every new control MUST have a visible label and be keyboard reachable; map errors MUST be associated with the City field.
- **FR-051**: Searching for a service city (via the search input) MUST select that city, place the pin at its center, and set location resolution to valid.
- **FR-052**: Using "Use my current location" MUST request browser geolocation, place the pin at the returned coordinates, resolve the municipality, and set location resolution based on whether the point is inside a service city or outside all five provinces.

**Data and demo behavior**

- **FR-046**: The initial demo data MUST seed 12 real DKAT products with bundled images and 12 historical orders spread across the five provinces, multiple months, and the four order statuses, in addition to the existing single demo account from the login slice.
- **FR-047**: A confirmed logout MUST remove every demo-owned key, restore the seeded products and orders, and sign the user out, preserving the login slice's reset behavior.
- **FR-048**: Stored records MUST be validated on read. Missing product restock thresholds MUST normalize to 5; orders missing city or coordinates MUST be treated as No map pin; malformed records MUST be discarded, never rendered as valid.
- **FR-049**: All data MUST persist in browser storage under the `cec:v1:` namespace; the feature MUST remain fully client-side with no backend or server API.
- **FR-050**: The feature MUST keep the existing Customer flow intact: login, shop, cart, checkout, and customer orders continue to work, and Customer users cannot reach personnel routes.

### Key Entities

- **Product**: A catalog item with ID, name, description, price, stock, restock threshold (default 5), and a bundled image. Shared by the shop, dashboard, and product management.
- **Order**: A customer order with the existing customer, item, total, payment, status, and date fields, plus city, province, latitude, and longitude for routing. Declined orders return their stock.
- **City**: A Region IV-A municipality with name, province, center coordinates, and boundary polygon. Used by checkout, the revenue map, and route calculation.
- **Route Plan**: The selected To Ship orders, their visit order, total distance, estimated time at 35 km/h, random-route time, and minutes saved.
- **Initial Demo Data**: The seeded 12 products and 12 historical orders restored on every confirmed logout, together with the single `customer@demo.example` demo account from the login slice (`Personnel` is an active role on that same account via `RoleSwitch`, not a second login).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A Personnel user can create a product and see it in the customer shop in under 60 seconds.
- **SC-002**: 100% of dashboard card values and chart totals match the stored orders after a refresh.
- **SC-003**: Every screen with a map becomes usable in under 1 second on a standard desktop browser, including with no network connection.
- **SC-004**: A route of 6 selected stops is computed and drawn in under 1 second, and the summary always shows optimal time, random time, and minutes saved.
- **SC-005**: 100% of To Ship orders with coordinates appear on the route screen; 0 orders without coordinates are included.
- **SC-006**: A Customer can complete checkout with a city and pin in under 2 minutes, and 100% of out-of-region pins are blocked before an order is created.
- **SC-007**: 100% of personnel status changes are visible on the customer orders page after a refresh.
- **SC-008**: 0 regressions in the existing login, shop, cart, checkout, and customer orders suites; `npm test`, `npm run test:e2e`, and `npm run build` pass before merge.
- **SC-009**: Side-by-side comparison with the real CAPSTONE dashboard, product module, transaction pages, route screen, and checkout shows matching colors, typography, layout, and DKAT branding.
- **SC-010**: After a confirmed logout, the demo returns to exactly 12 seeded products and 12 seeded orders, with no earlier changes or drafts left behind.

## Assumptions

- Exactly one Personnel role with full access; the real project's Employee/Admin split is not reproduced.
- The demo remains frontend-only with browser storage as the only source of truth; no backend, server API, or database is introduced.
- Region IV-A is the service area: Batangas, Cavite, Laguna, Quezon, and Rizal. City boundaries and center points come from the real CAPSTONE map data and are bundled with the demo.
- The store location is fixed at `13.9653472, 121.0304496`, matching the real project's default store coordinates.
- Travel time uses an average urban speed of 35 km/h, matching the real route screen.
- Online map tiles are optional; bundled boundaries are the primary map layer so the demo works offline.
- The delivery fee stays a flat ₱50; distance-based pricing is out of scope.
- Categories, product image uploads, employee accounts, store information, site selection, machine-learning forecasting, turn-by-turn navigation, and payment processing are out of scope for this slice.
- The 12 seeded products use real DKAT catalog names and bundled images; the 12 seeded orders use realistic Region IV-A addresses and spread across the last 12 months and the four statuses.
- Existing login, session, role-switch, logout-reset, shop, cart, checkout, and customer-orders behavior from the earlier slices is unchanged.
- Desktop browsers are the primary target; mobile is best-effort.
- One feature spec covers the whole personnel demo; the dashboard, products, and transactions are P1, while route optimization and the checkout pin are P2.
