import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../../components/Modal';
import { PersonnelShell } from '../../components/personnel/PersonnelShell';
import { buildRoutePlan } from '../../data/route';
import { createOsrmRouteProvider } from '../../data/osrm';
import { getCachedRoadRoute, saveCachedRoadRoute } from '../../data/routeCache';
import {
  getRoutableToShipOrders,
  updateOrderStatus,
} from '../../data/shop';
import type { RoutePlan, RouteStop, RoutableOrder } from '../../types/entities';
import './route.css';

const RouteMap = lazy(() => import('../../components/maps/RouteMap'));

const TRANSITION_ERROR =
  'The order could not be updated. The route has been refreshed from storage.';
const STORAGE_ERROR =
  'The order could not be saved in this browser. The route has been refreshed.';

function toRouteStop(order: RoutableOrder): RouteStop {
  return {
    orderId: order.id,
    customerName: order.customerName,
    address: order.address,
    city: order.city,
    province: order.province,
    latitude: order.latitude,
    longitude: order.longitude,
    total: order.total,
  };
}

function planForOrders(
  stops: readonly RoutableOrder[],
  selected: ReadonlySet<string>,
): RoutePlan | null {
  const chosen = stops
    .filter((order) => selected.has(order.id))
    .map(toRouteStop);
  if (chosen.length === 0) return null;
  return buildRoutePlan(chosen);
}

/**
 * Personnel Route Optimization workspace: select To Ship orders with map
 * pins, optimize the store -> stops -> store route at 35 km/h, inspect the
 * numbered Leaflet map, and mark stops delivered without leaving the map.
 */
export default function RouteOptimizationPage() {
  const [initialStops] = useState<RoutableOrder[]>(() =>
    getRoutableToShipOrders(),
  );
  const [stops, setStops] = useState<RoutableOrder[]>(initialStops);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(initialStops.map((order) => order.id)),
  );
  const [plan, setPlan] = useState<RoutePlan | null>(null);
  const [pendingDeliver, setPendingDeliver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [routingLoading, setRoutingLoading] = useState(false);

  const selectedStops = useMemo(
    () => stops.filter((order) => selectedIds.has(order.id)).map(toRouteStop),
    [stops, selectedIds],
  );

  const selectedCount = selectedIds.size;
  const stopCount = stops.length;

  const applyLiveRoadPlan = useCallback(async (roadStops: readonly RouteStop[]) => {
    if (roadStops.length === 0) return;
    setRoutingLoading(true);
    try {
      const provider = createOsrmRouteProvider();
      const roadPlan = await provider.fetchRoadRoute(roadStops);
      saveCachedRoadRoute(roadStops, roadPlan);
      setPlan(roadPlan);
    } catch {
      const cached = getCachedRoadRoute(roadStops);
      setPlan(cached ?? buildRoutePlan(roadStops));
    } finally {
      setRoutingLoading(false);
    }
  }, []);

  const applySelection = (nextSelected: Set<string>) => {
    setSelectedIds(nextSelected);
    if (plan) {
      const nextPlan = planForOrders(stops, nextSelected);
      setPlan(nextPlan);
      if (nextPlan) void applyLiveRoadPlan(nextPlan.stops);
    }
  };

  const toggleStop = (orderId: string, checked: boolean) => {
    const next = new Set(selectedIds);
    if (checked) next.add(orderId);
    else next.delete(orderId);
    applySelection(next);
  };

  const handleOptimize = useCallback(async () => {
    if (selectedStops.length === 0) return;
    setError(null);

    const fallback = buildRoutePlan(selectedStops);
    setPlan(fallback);
    setRoutingLoading(true);

    try {
      const provider = createOsrmRouteProvider();
      const roadPlan = await provider.fetchRoadRoute(selectedStops);
      saveCachedRoadRoute(selectedStops, roadPlan);
      setPlan(roadPlan);
    } catch {
      const cached = getCachedRoadRoute(selectedStops);
      setPlan(cached ?? fallback);
      setError(
        cached
          ? 'Live roads are unavailable. Showing the cached road route.'
          : 'Live roads are unavailable. Showing an offline straight-line estimate.',
      );
    } finally {
      setRoutingLoading(false);
    }
  }, [selectedStops]);

  const refreshRoute = () => {
    const nextStops = getRoutableToShipOrders();
    const nextSelected = new Set(
      nextStops
        .filter((order) => selectedIds.has(order.id))
        .map((order) => order.id),
    );
    setStops(nextStops);
    setSelectedIds(nextSelected);
    if (plan) {
      const nextPlan = planForOrders(nextStops, nextSelected);
      setPlan(nextPlan);
      if (nextPlan) void applyLiveRoadPlan(nextPlan.stops);
    }
  };

  const handleMarkDelivered = (orderId: string) => {
    setPendingDeliver(orderId);
  };

  const handleConfirmDeliver = () => {
    if (!pendingDeliver) return;
    const orderId = pendingDeliver;
    setPendingDeliver(null);
    const result = updateOrderStatus(orderId, 'Delivered');
    if (!result.ok) {
      setError(
        result.reason === 'storage-error' ? STORAGE_ERROR : TRANSITION_ERROR,
      );
      refreshRoute();
      return;
    }
    setError(null);
    refreshRoute();
  };

  return (
    <PersonnelShell>
      <div className="dashboard-content route-content" data-testid="route-page">
        <header className="route-intro">
          <div>
            <span className="route-eyebrow">Personnel workspace</span>
            <h2>Route Optimization</h2>
            <p>
              Choose To Ship deliveries, optimize the trip from DKAT Store with
              real road geometry, and mark stops delivered straight from the map.
            </p>
          </div>
        </header>

        {error ? (
          <div
            className="alert alert-danger route-error"
            role="alert"
            data-testid="route-error"
          >
            <i className="bi bi-exclamation-triangle" aria-hidden="true" />{' '}
            {error}
          </div>
        ) : null}

        {stops.length === 0 ? (
          <section
            className="route-panel route-empty"
            data-testid="route-empty"
            aria-labelledby="route-empty-heading"
          >
            <span className="route-empty-icon" aria-hidden="true">
              <i className="bi bi-truck" />
            </span>
            <h3 id="route-empty-heading">No routable deliveries yet</h3>
            <p>
              To Ship orders with a saved map pin will appear here. Move
              Pending orders to To Ship from Transactions, then come back to
              plan the route.
            </p>
            <Link
              className="route-empty-link"
              to="/dashboard/transactions"
              data-testid="route-empty-transactions-link"
            >
              Go to Transactions
            </Link>
          </section>
        ) : (
          <div className="route-layout">
            <aside className="route-side-panel">
              <section
                className="route-panel route-stops-panel"
                aria-labelledby="route-stops-heading"
              >
                <header className="route-panel-heading">
                  <div>
                    <span className="route-eyebrow">To Ship deliveries</span>
                    <h3 id="route-stops-heading">Delivery stops</h3>
                  </div>
                  <span
                    className="route-selected-count"
                    data-testid="route-selected-count"
                  >
                    {selectedCount} of {stopCount} stops selected
                  </span>
                </header>

                <ul className="route-stops" data-testid="route-stops">
                  {stops.map((order) => (
                    <li key={order.id} className="route-stop-item">
                      <label
                        className="route-stop-label"
                        htmlFor={`route-stop-${order.id}`}
                      >
                        <input
                          id={`route-stop-${order.id}`}
                          className="route-stop-checkbox"
                          type="checkbox"
                          checked={selectedIds.has(order.id)}
                          onChange={(event) =>
                            toggleStop(order.id, event.target.checked)
                          }
                          data-testid={`route-stop-${order.id}`}
                        />
                        <span className="route-stop-info">
                          <span className="route-stop-topline">
                            <span className="route-stop-order">{order.id}</span>
                            <span className="route-stop-customer">
                              {order.customerName}
                            </span>
                          </span>
                          <span className="route-stop-city">
                            <i className="bi bi-geo-alt" aria-hidden="true" />{' '}
                            {order.city}, {order.province}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>

                {selectedCount === 0 ? (
                  <p
                    className="route-select-hint"
                    role="status"
                    data-testid="route-select-hint"
                  >
                    Select at least one stop to optimize.
                  </p>
                ) : null}

                <button
                  type="button"
                  className="route-optimize-button"
                  onClick={handleOptimize}
                  disabled={selectedCount === 0}
                  data-testid="optimize-route"
                >
                  <i className="bi bi-signpost-split" aria-hidden="true" />{' '}
                  Optimize Route
                </button>
              </section>

              {plan ? (
                <section
                  className="route-panel route-summary"
                  data-testid="route-summary"
                  aria-labelledby="route-summary-heading"
                >
                  <header className="route-panel-heading">
                    <div>
                      <span className="route-eyebrow">Route plan</span>
                      <h3 id="route-summary-heading">Optimized route</h3>
                    </div>
                    <span className="route-summary-stops" data-testid="route-source">
                      {routingLoading
                        ? 'Routing…'
                        : plan.source === 'osrm'
                          ? 'OSRM road route'
                          : plan.source === 'cache'
                            ? 'Cached road route'
                            : 'Offline estimate'}
                    </span>
                    <span className="route-summary-stops">
                      {plan.visitOrder.length}{' '}
                      {plan.visitOrder.length === 1 ? 'stop' : 'stops'}
                    </span>
                  </header>
                  <dl className="route-metrics">
                    <div>
                      <dt>Total distance</dt>
                      <dd data-testid="route-distance">
                        {plan.totalDistanceKm.toFixed(1)} km
                      </dd>
                    </div>
                    <div>
                      <dt>
                        {plan.source === 'offline'
                          ? 'Estimated travel time (35 km/h)'
                          : 'Estimated travel time (OSRM)'}
                      </dt>
                      <dd data-testid="route-optimal-time">
                        {plan.optimalMinutes.toFixed(1)} min
                      </dd>
                    </div>
                    <div>
                      <dt>Random route time</dt>
                      <dd data-testid="route-random-time">
                        {plan.randomMinutes.toFixed(1)} min
                      </dd>
                    </div>
                    <div className="route-metric-saved">
                      <dt>Time saved</dt>
                      <dd data-testid="route-minutes-saved">
                        {plan.minutesSaved.toFixed(1)} min
                      </dd>
                    </div>
                  </dl>
                  <p className="route-summary-note">
                    Store →{' '}
                    {plan.visitOrder.map((stop) => stop.orderId).join(' → ')} →
                    Store
                  </p>
                  {plan.source !== 'osrm' ? (
                    <button
                      type="button"
                      className="route-retry-button"
                      data-testid="route-retry"
                      onClick={() => void handleOptimize()}
                      disabled={routingLoading}
                    >
                      Retry live roads
                    </button>
                  ) : null}
                </section>
              ) : null}
            </aside>

            <section
              className="route-panel route-map-panel"
              aria-label="Delivery route map"
            >
              <header className="route-panel-heading">
                <div>
                  <span className="route-eyebrow">Region IV-A map</span>
                  <h3>Delivery route</h3>
                </div>
                <span className="route-map-legend">
                  <span className="route-map-legend-item">
                    <span className="route-legend-dot route-legend-store" />{' '}
                    Store
                  </span>
                  <span className="route-map-legend-item">
                    <span className="route-legend-dot route-legend-stop" />{' '}
                    Visit order
                  </span>
                </span>
              </header>
              <Suspense
                fallback={
                  <div className="route-map-loading" role="status">
                    Loading route map…
                  </div>
                }
              >
                <RouteMap
                  stops={selectedStops}
                  plan={plan}
                  onMarkDelivered={handleMarkDelivered}
                />
              </Suspense>
            </section>
          </div>
        )}

        {pendingDeliver ? (
          <Modal
            title={`Mark order ${pendingDeliver} as delivered?`}
            onClose={() => setPendingDeliver(null)}
            size="sm"
            footer={
              <>
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setPendingDeliver(null)}
                  data-testid="cancel-order-action"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn route-confirm-button"
                  onClick={handleConfirmDeliver}
                  data-testid="confirm-deliver-order"
                >
                  Mark Delivered
                </button>
              </>
            }
          >
            <p className="route-dialog-copy">
              {pendingDeliver} will be marked as delivered and removed from the
              route. The customer&apos;s order history will show Delivered. This
              cannot be undone.
            </p>
          </Modal>
        ) : null}
      </div>
    </PersonnelShell>
  );
}
