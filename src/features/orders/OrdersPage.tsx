import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { CustomerNavbar } from '../../components/CustomerNavbar';
import {
  formatOrderDate,
  formatPaymentMethod,
  formatPeso,
  getCart,
  getCartCount,
  getCustomerOrders,
} from '../../data/shop';
import type { Order, OrderStatus } from '../../types/entities';
import '../../styles/capstone/customer.css';
import '../shop/shop.css';
import './orders.css';

const PROGRESS_STEPS: readonly OrderStatus[] = [
  'Pending',
  'To Ship',
  'Delivered',
];

function statusSlug(status: OrderStatus): string {
  return status.toLowerCase().replace(/\s+/g, '-');
}

function progressState(
  step: OrderStatus,
  status: OrderStatus,
): 'done' | 'current' | 'upcoming' {
  const currentIndex = PROGRESS_STEPS.indexOf(status);
  const stepIndex = PROGRESS_STEPS.indexOf(step);
  if (stepIndex < currentIndex) return 'done';
  if (stepIndex === currentIndex) return 'current';
  return 'upcoming';
}

/** Customer order history with delivery status and expandable order cards. */
export default function OrdersPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [orders] = useState<Order[]>(() =>
    session ? getCustomerOrders(session.email) : [],
  );
  const [cartCount] = useState(() => getCartCount(getCart()));

  if (!session) return null;

  return (
    <div className="shop-page orders-page">
      <CustomerNavbar
        ariaLabel="My orders"
        cartCount={cartCount}
        onOpenCart={() => navigate('/shop', { state: { openCart: true } })}
      />

      <main className="orders-main">
        <div className="container">
          <header className="orders-header">
            <span className="shop-eyebrow">
              <i className="bi bi-receipt" aria-hidden="true" />
              Customer account
            </span>
            <h1 id="orders-heading">My Orders</h1>
            <p className="orders-copy">
              Track delivery status and review items for every order placed in
              this demo session.
            </p>
          </header>

          {orders.length === 0 ? (
            <section
              className="orders-empty"
              data-testid="orders-empty"
              aria-labelledby="orders-empty-heading"
            >
              <i className="bi bi-bag orders-empty-icon" aria-hidden="true" />
              <h2 id="orders-empty-heading">No orders yet</h2>
              <p>
                When you place an order, it will appear here with its delivery
                status.
              </p>
              <Link
                to="/shop"
                className="btn-shop-now"
                data-testid="orders-start-shopping"
              >
                Start shopping
              </Link>
            </section>
          ) : (
            <div className="orders-list" data-testid="orders-list">
              {orders.map((order) => (
                <details
                  className="order-card"
                  key={order.id}
                  data-testid={`order-${order.id}`}
                >
                  <summary
                    className="order-card-summary"
                    data-testid={`order-summary-${order.id}`}
                  >
                    <span className="order-summary-id">{order.id}</span>
                    <span className="order-summary-date">
                      {formatOrderDate(order.createdAt)}
                    </span>
                    <span
                      className={`order-status status-${statusSlug(order.status)}`}
                      data-testid={`order-status-${order.id}`}
                    >
                      {order.status}
                    </span>
                    <span
                      className="order-summary-total"
                      data-testid={`order-total-${order.id}`}
                    >
                      {formatPeso(order.total)}
                    </span>
                    <i
                      className="bi bi-chevron-down order-summary-chevron"
                      aria-hidden="true"
                    />
                  </summary>

                  <div className="order-card-body">
                    {order.status !== 'Declined' ? (
                      <ol
                        className="order-progress"
                        data-testid={`order-progress-${order.id}`}
                        aria-label="Delivery progress"
                      >
                        {PROGRESS_STEPS.map((step) => {
                          const state = progressState(step, order.status);
                          return (
                            <li
                              key={step}
                              className={`order-progress-step is-${state}`}
                              aria-current={
                                state === 'current' ? 'step' : undefined
                              }
                            >
                              <span
                                className="order-progress-dot"
                                aria-hidden="true"
                              />
                              <span>{step}</span>
                            </li>
                          );
                        })}
                      </ol>
                    ) : (
                      <p
                        className="order-declined-note"
                        data-testid={`order-declined-${order.id}`}
                      >
                        This order was declined. Its items were returned to shop
                        stock.
                      </p>
                    )}

                    <h2 className="order-section-title">Items</h2>
                    <ul
                      className="order-items"
                      data-testid={`order-items-${order.id}`}
                    >
                      {order.items.map((item) => (
                        <li key={item.productId}>
                          <span>
                            {item.name} × {item.quantity}
                          </span>
                          <span>{formatPeso(item.lineTotal)}</span>
                        </li>
                      ))}
                    </ul>

                    <dl className="order-totals">
                      <div>
                        <dt>Subtotal</dt>
                        <dd>{formatPeso(order.subtotal)}</dd>
                      </div>
                      <div>
                        <dt>Delivery fee</dt>
                        <dd>{formatPeso(order.deliveryFee)}</dd>
                      </div>
                      <div className="order-total-row">
                        <dt>Total</dt>
                        <dd>{formatPeso(order.total)}</dd>
                      </div>
                    </dl>

                    <div className="order-delivery-details">
                      <p>
                        <strong>Deliver to:</strong> {order.address}
                      </p>
                      <p>
                        <strong>Phone:</strong> {order.phone}
                      </p>
                      <p>
                        <strong>Payment:</strong>{' '}
                        {formatPaymentMethod(order.paymentMethod)}
                      </p>
                      {order.note ? (
                        <p>
                          <strong>Note:</strong> {order.note}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </details>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
