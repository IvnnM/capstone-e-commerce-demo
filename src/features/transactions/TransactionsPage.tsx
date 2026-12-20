import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Modal } from '../../components/Modal';
import { PersonnelShell } from '../../components/personnel/PersonnelShell';
import {
  formatOrderDate,
  formatPaymentMethod,
  formatPeso,
  getOrderQueue,
  hasMapPin,
  updateOrderStatus,
} from '../../data/shop';
import type { Order, OrderStatus } from '../../types/entities';
import './transactions.css';

type TabKey = 'pending' | 'to-ship' | 'delivered' | 'declined';

interface TabDefinition {
  key: TabKey;
  label: string;
  status: OrderStatus;
}

const TABS: readonly TabDefinition[] = [
  { key: 'pending', label: 'Pending', status: 'Pending' },
  { key: 'to-ship', label: 'To Ship', status: 'To Ship' },
  { key: 'delivered', label: 'Delivered', status: 'Delivered' },
  { key: 'declined', label: 'Declined', status: 'Declined' },
];

interface PendingAction {
  kind: 'decline' | 'deliver';
  orderId: string;
}

const TRANSITION_ERROR =
  'The order could not be updated. The list has been refreshed from storage.';
const STORAGE_ERROR =
  'The order could not be saved in this browser. The list has been refreshed.';

function isTabKey(value: string | null): value is TabKey {
  return value === 'pending' || value === 'to-ship' || value === 'delivered' || value === 'declined';
}

function statusClass(status: OrderStatus): string {
  if (status === 'Pending') return 'status-pending';
  if (status === 'To Ship') return 'status-to-ship';
  if (status === 'Delivered') return 'status-delivered';
  return 'status-declined';
}

function formatOrderLocation(order: Order): string {
  if (order.city && order.province) return `${order.city}, ${order.province}`;
  return 'No map pin';
}

function matchesSearch(order: Order, term: string): boolean {
  if (!term) return true;
  return (
    order.id.toLowerCase().includes(term) ||
    order.customerName.toLowerCase().includes(term) ||
    order.customerEmail.toLowerCase().includes(term)
  );
}

/**
 * Personnel transaction workspace: Pending / To Ship / Delivered / Declined
 * tabs backed by the `?tab=` query param, order detail cards, scoped search,
 * immediate Pending -> To Ship movement, and confirmation dialogs for
 * declining (restores stock once) or delivering an order.
 */
export default function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: TabKey = isTabKey(rawTab) ? rawTab : 'pending';
  const [orders, setOrders] = useState<Order[]>(() => getOrderQueue());
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  useEffect(() => {
    setOrders(getOrderQueue());
  }, [activeTab]);

  const counts = useMemo(() => {
    const next: Record<TabKey, number> = {
      pending: 0,
      'to-ship': 0,
      delivered: 0,
      declined: 0,
    };
    for (const order of orders) {
      if (order.status === 'Pending') next.pending += 1;
      else if (order.status === 'To Ship') next['to-ship'] += 1;
      else if (order.status === 'Delivered') next.delivered += 1;
      else next.declined += 1;
    }
    return next;
  }, [orders]);

  const activeStatus = TABS.find((tab) => tab.key === activeTab)?.status;
  const searchTerm = search.trim().toLowerCase();
  const visibleOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.status === activeStatus && matchesSearch(order, searchTerm),
      ),
    [orders, activeStatus, searchTerm],
  );

  const selectTab = (key: TabKey) => {
    setSearchParams({ tab: key });
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft')
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = TABS[nextIndex];
    if (!nextTab) return;
    selectTab(nextTab.key);
    document.getElementById(`transactions-tab-${nextTab.key}`)?.focus();
  };

  const refreshOrders = () => {
    setOrders(getOrderQueue());
  };

  const applyTransition = (orderId: string, nextStatus: OrderStatus) => {
    const result = updateOrderStatus(orderId, nextStatus);
    refreshOrders();
    if (result.ok) {
      setError(null);
      return;
    }
    setError(result.reason === 'storage-error' ? STORAGE_ERROR : TRANSITION_ERROR);
  };

  const handleToShip = (orderId: string) => {
    applyTransition(orderId, 'To Ship');
  };

  const handleConfirmAction = () => {
    if (!pendingAction) return;
    const { kind, orderId } = pendingAction;
    setPendingAction(null);
    applyTransition(orderId, kind === 'decline' ? 'Declined' : 'Delivered');
  };

  const actionOrder = pendingAction
    ? orders.find((order) => order.id === pendingAction.orderId)
    : undefined;

  return (
    <PersonnelShell>
      <div
        className="dashboard-content transactions-content"
        data-testid="transactions-page"
      >
        <header className="transactions-intro">
          <div>
            <span className="transactions-eyebrow">Personnel workspace</span>
            <h2>Transactions</h2>
            <p>
              Review customer orders by status, search for a specific order or
              customer, and move orders through fulfillment.
            </p>
          </div>
        </header>

        {error ? (
          <div
            className="alert alert-danger transactions-error"
            role="alert"
            data-testid="transactions-error"
          >
            {error}
          </div>
        ) : null}

        <div className="transactions-toolbar">
          <div className="transactions-search-field">
            <label htmlFor="transactions-search">Search transactions</label>
            <div className="transactions-input-wrap">
              <i className="bi bi-search" aria-hidden="true" />
              <input
                id="transactions-search"
                className="form-control"
                type="search"
                placeholder="Search by order ID, name, or email"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                data-testid="transactions-search"
              />
            </div>
          </div>

          <div
            className="transactions-tabs"
            role="tablist"
            aria-label="Order status"
          >
            {TABS.map((tab, index) => {
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  id={`transactions-tab-${tab.key}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="transactions-panel"
                  tabIndex={selected ? 0 : -1}
                  className={`transactions-tab${selected ? ' active' : ''}`}
                  onClick={() => selectTab(tab.key)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  data-testid={`tab-${tab.key}`}
                >
                  <span>{tab.label}</span>
                  <span
                    className="transactions-tab-count"
                    data-testid={`tab-count-${tab.key}`}
                  >
                    {counts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <section
          id="transactions-panel"
          className="transactions-panel"
          role="tabpanel"
          aria-labelledby={`transactions-tab-${activeTab}`}
        >
          {visibleOrders.length === 0 ? (
            <p className="transactions-empty" data-testid="transactions-empty">
              No orders match this view.
            </p>
          ) : (
            <div className="transactions-list">
              {visibleOrders.map((order) => (
                <article
                  key={order.id}
                  className="transaction-card"
                  data-testid={`transaction-order-${order.id}`}
                  aria-label={`Order ${order.id}`}
                >
                  <header className="transaction-card-header">
                    <div className="transaction-id-group">
                      <span className="transaction-id">{order.id}</span>
                      <span
                        className="transaction-date"
                        data-testid={`order-date-${order.id}`}
                      >
                        {formatOrderDate(order.createdAt)}
                      </span>
                    </div>
                    <span
                      className={`transaction-status ${statusClass(order.status)}`}
                      data-testid={`order-status-${order.id}`}
                    >
                      {order.status}
                    </span>
                  </header>

                  <div className="transaction-card-body">
                    <section
                      className="transaction-section transaction-customer"
                      aria-label={`Customer details for ${order.id}`}
                    >
                      <h4 className="transaction-section-title">Customer</h4>
                      <dl className="transaction-details">
                        <div>
                          <dt>Name</dt>
                          <dd data-testid={`order-customer-${order.id}`}>
                            {order.customerName}
                          </dd>
                        </div>
                        <div>
                          <dt>Email</dt>
                          <dd data-testid={`order-email-${order.id}`}>
                            {order.customerEmail}
                          </dd>
                        </div>
                        <div>
                          <dt>Phone</dt>
                          <dd data-testid={`order-phone-${order.id}`}>
                            {order.phone}
                          </dd>
                        </div>
                        <div>
                          <dt>Address</dt>
                          <dd data-testid={`order-address-${order.id}`}>
                            {order.address}
                          </dd>
                        </div>
                        <div>
                          <dt>Delivery location</dt>
                          <dd
                            className={
                              hasMapPin(order)
                                ? 'transaction-location'
                                : 'transaction-location transaction-no-pin'
                            }
                            data-testid={`order-location-${order.id}`}
                          >
                            {formatOrderLocation(order)}
                          </dd>
                        </div>
                      </dl>
                    </section>

                    <section
                      className="transaction-section transaction-items-section"
                      aria-label={`Items for ${order.id}`}
                    >
                      <h4 className="transaction-section-title">Items</h4>
                      <ul
                        className="transaction-items"
                        data-testid={`order-items-${order.id}`}
                      >
                        {order.items.map((item, index) => (
                          <li
                            key={`${order.id}-item-${index}`}
                            className="transaction-item"
                          >
                            <img
                              className="transaction-item-image"
                              src={item.image}
                              alt=""
                            />
                            <span className="transaction-item-name">
                              {item.name} × {item.quantity}
                            </span>
                            <span className="transaction-item-total">
                              {formatPeso(item.lineTotal)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {order.note.trim() ? (
                        <p
                          className="transaction-note"
                          data-testid={`order-note-${order.id}`}
                        >
                          <i className="bi bi-sticky" aria-hidden="true" />{' '}
                          {order.note}
                        </p>
                      ) : null}
                    </section>
                  </div>

                  <footer className="transaction-card-footer">
                    <dl className="transaction-totals">
                      <div>
                        <dt>Subtotal</dt>
                        <dd data-testid={`order-subtotal-${order.id}`}>
                          {formatPeso(order.subtotal)}
                        </dd>
                      </div>
                      <div>
                        <dt>Delivery fee</dt>
                        <dd data-testid={`order-delivery-fee-${order.id}`}>
                          {formatPeso(order.deliveryFee)}
                        </dd>
                      </div>
                      <div className="transaction-total-row">
                        <dt>Total</dt>
                        <dd data-testid={`order-total-${order.id}`}>
                          {formatPeso(order.total)}
                        </dd>
                      </div>
                      <div>
                        <dt>Payment</dt>
                        <dd data-testid={`order-payment-${order.id}`}>
                          {formatPaymentMethod(order.paymentMethod)}
                        </dd>
                      </div>
                    </dl>

                    {order.status === 'Pending' ? (
                      <div className="transaction-actions">
                        <button
                          type="button"
                          className="btn-transaction btn-transaction-decline"
                          onClick={() =>
                            setPendingAction({ kind: 'decline', orderId: order.id })
                          }
                          data-testid={`order-decline-${order.id}`}
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          className="btn-transaction btn-transaction-primary"
                          onClick={() => handleToShip(order.id)}
                          data-testid={`order-to-ship-${order.id}`}
                        >
                          To Ship
                        </button>
                      </div>
                    ) : null}

                    {order.status === 'To Ship' ? (
                      <div className="transaction-actions">
                        <button
                          type="button"
                          className="btn-transaction btn-transaction-primary"
                          onClick={() =>
                            setPendingAction({ kind: 'deliver', orderId: order.id })
                          }
                          data-testid={`order-deliver-${order.id}`}
                        >
                          Delivered
                        </button>
                      </div>
                    ) : null}
                  </footer>
                </article>
              ))}
            </div>
          )}
        </section>

        {pendingAction ? (
          <Modal
            title={
              pendingAction.kind === 'decline'
                ? `Decline order ${pendingAction.orderId}?`
                : `Mark order ${pendingAction.orderId} as delivered?`
            }
            onClose={() => setPendingAction(null)}
            size="sm"
            footer={
              <>
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setPendingAction(null)}
                  data-testid="cancel-order-action"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={
                    pendingAction.kind === 'decline'
                      ? 'btn btn-danger'
                      : 'btn btn-transaction btn-transaction-primary'
                  }
                  onClick={handleConfirmAction}
                  data-testid={
                    pendingAction.kind === 'decline'
                      ? 'confirm-decline-order'
                      : 'confirm-deliver-order'
                  }
                >
                  {pendingAction.kind === 'decline' ? 'Decline Order' : 'Mark Delivered'}
                </button>
              </>
            }
          >
            {pendingAction.kind === 'decline' ? (
              <p className="transaction-dialog-copy">
                {pendingAction.orderId}
                {actionOrder ? ` for ${actionOrder.customerName}` : ''} will be
                declined. The stock for its items will be restored to the
                catalog. This cannot be undone.
              </p>
            ) : (
              <p className="transaction-dialog-copy">
                {pendingAction.orderId}
                {actionOrder ? ` for ${actionOrder.customerName}` : ''} will be
                marked as delivered. This cannot be undone.
              </p>
            )}
          </Modal>
        ) : null}
      </div>
    </PersonnelShell>
  );
}
