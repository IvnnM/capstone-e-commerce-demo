import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { LogoutDialog } from '../../components/LogoutDialog';
import { RoleSwitch } from '../../components/RoleSwitch';
import {
  formatOrderDate,
  formatPaymentMethod,
  formatPeso,
  getOrderQueue,
  updateOrderStatus,
} from '../../data/shop';
import type { Order, OrderStatus } from '../../types/entities';
import '../../styles/capstone/personnel.css';
import './dashboard.css';

const QUEUE_UPDATE_ERROR =
  'The order could not be updated in this browser. Try again.';

function statusSlug(status: OrderStatus): string {
  return status.toLowerCase().replace(/\s+/g, '-');
}

/**
 * Personnel workspace. Keeps the real CAPSTONE personnel page look
 * (#003366 header, #023a4a sidebar, #eff2f1 body) and hosts the minimal
 * order queue used to move customer orders through delivery.
 */
export default function DashboardPage() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [orders, setOrders] = useState<Order[]>(() => getOrderQueue());
  const [queueError, setQueueError] = useState<string | null>(null);

  if (!session) return null;

  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const closeLogoutConfirm = () => setShowLogoutConfirm(false);
  const confirmLogout = () => {
    setShowLogoutConfirm(false);
    logout();
    navigate('/shop', { replace: true });
  };

  const handleStatusChange = (orderId: string, nextStatus: OrderStatus) => {
    const result = updateOrderStatus(orderId, nextStatus);
    if (!result.ok) {
      setQueueError(QUEUE_UPDATE_ERROR);
      return;
    }
    setOrders(getOrderQueue());
    setQueueError(null);
  };

  return (
    <div className="dashboard-page">
      <header className="personnel-header">
        <div className="container-fluid d-flex flex-wrap justify-content-between align-items-center gap-2">
          <h1 className="personnel-welcome m-0">Welcome, {session.name}!</h1>
          <span className="personnel-date">{todayLabel}</span>
        </div>
      </header>

      <div className="personnel-shell">
        <aside
          className="personnel-sidebar"
          aria-label="Personnel navigation and account"
        >
          <div className="profile-section">
            <i className="bi bi-person-circle profile-icon" aria-hidden="true" />
            <div className="profile-info">
              <div className="username" data-testid="signed-in-user">
                {session.name}
              </div>
              <div className="role">
                {session.role} · {session.email}
              </div>
            </div>
          </div>

          <div className="sidebar-controls">
            <RoleSwitch className="sidebar-role-switch" />
            <button
              type="button"
              className="btn-personnel-logout"
              onClick={() => setShowLogoutConfirm(true)}
              data-testid="logout"
            >
              <i className="bi bi-box-arrow-right" aria-hidden="true" />
              Logout
            </button>
          </div>

          <nav className="sidebar-nav" aria-label="Personnel modules">
            <span className="sidebar-item active" aria-current="page">
              <i className="bi bi-speedometer2" aria-hidden="true" />
              Dashboard
            </span>
            <span className="sidebar-item">
              <i className="bi bi-box-seam" aria-hidden="true" />
              Products
            </span>
            <span className="sidebar-item">
              <i className="bi bi-receipt" aria-hidden="true" />
              Transactions
            </span>
          </nav>
        </aside>

        <main className="personnel-main">
          <section
            className="personnel-placeholder-card"
            aria-labelledby="dashboard-heading"
          >
            <span className="dashboard-eyebrow">Personnel workspace</span>
            <h2 id="dashboard-heading">Dashboard</h2>
            <p className="dashboard-placeholder-copy">
              Review incoming customer orders and update their delivery status.
              Product and account management modules arrive in a later slice.
            </p>
            <p className="dashboard-signed-in">
              Signed in as {session.name} ({session.role})
            </p>
            <p className="dashboard-email">{session.email}</p>
          </section>

          <section
            className="order-queue"
            aria-labelledby="order-queue-heading"
            data-testid="order-queue"
          >
            <header className="order-queue-header">
              <div>
                <span className="dashboard-eyebrow">Transactions</span>
                <h2 id="order-queue-heading">Order queue</h2>
              </div>
              <span className="order-queue-count" data-testid="order-queue-count">
                {orders.length} {orders.length === 1 ? 'order' : 'orders'}
              </span>
            </header>

            {queueError ? (
              <div
                className="alert alert-danger"
                role="alert"
                data-testid="order-queue-error"
              >
                {queueError}
              </div>
            ) : null}

            {orders.length === 0 ? (
              <p className="order-queue-empty" data-testid="order-queue-empty">
                No customer orders yet. New orders placed at checkout will
                appear here.
              </p>
            ) : (
              <ul className="order-queue-list">
                {orders.map((order) => (
                  <li
                    className="queue-order"
                    key={order.id}
                    data-testid={`queue-order-${order.id}`}
                  >
                    <div className="queue-order-head">
                      <div>
                        <strong className="queue-order-id">{order.id}</strong>
                        <span className="queue-order-date">
                          {formatOrderDate(order.createdAt)}
                        </span>
                      </div>
                      <span
                        className={`queue-status status-${statusSlug(order.status)}`}
                        data-testid={`queue-status-${order.id}`}
                      >
                        {order.status}
                      </span>
                    </div>

                    <div className="queue-order-customer">
                      <p>
                        <strong>{order.customerName}</strong> ·{' '}
                        {order.customerEmail}
                      </p>
                      <p>
                        {order.phone} · {order.address}
                      </p>
                      {order.note ? <p>Note: {order.note}</p> : null}
                    </div>

                    <ul className="queue-items">
                      {order.items.map((item) => (
                        <li key={item.productId}>
                          <span>
                            {item.name} × {item.quantity}
                          </span>
                          <span>{formatPeso(item.lineTotal)}</span>
                        </li>
                      ))}
                    </ul>

                    <dl className="queue-totals">
                      <div>
                        <dt>Subtotal</dt>
                        <dd>{formatPeso(order.subtotal)}</dd>
                      </div>
                      <div>
                        <dt>Delivery fee</dt>
                        <dd>{formatPeso(order.deliveryFee)}</dd>
                      </div>
                      <div className="queue-total-row">
                        <dt>Total</dt>
                        <dd>{formatPeso(order.total)}</dd>
                      </div>
                    </dl>

                    <p className="queue-payment">
                      Payment: {formatPaymentMethod(order.paymentMethod)}
                    </p>

                    {order.status === 'Pending' ? (
                      <div className="queue-actions">
                        <button
                          type="button"
                          className="btn-queue-primary"
                          onClick={() =>
                            handleStatusChange(order.id, 'To Ship')
                          }
                          aria-label={`Mark ${order.id} as To Ship`}
                          data-testid={`queue-to-ship-${order.id}`}
                        >
                          To Ship
                        </button>
                        <button
                          type="button"
                          className="btn-queue-decline"
                          onClick={() =>
                            handleStatusChange(order.id, 'Declined')
                          }
                          aria-label={`Decline ${order.id}`}
                          data-testid={`queue-decline-${order.id}`}
                        >
                          Decline
                        </button>
                      </div>
                    ) : null}

                    {order.status === 'To Ship' ? (
                      <div className="queue-actions">
                        <button
                          type="button"
                          className="btn-queue-primary"
                          onClick={() =>
                            handleStatusChange(order.id, 'Delivered')
                          }
                          aria-label={`Mark ${order.id} as Delivered`}
                          data-testid={`queue-deliver-${order.id}`}
                        >
                          Delivered
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      </div>

      {showLogoutConfirm ? (
        <LogoutDialog onCancel={closeLogoutConfirm} onConfirm={confirmLogout} />
      ) : null}
    </div>
  );
}
