import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  DELIVERY_FEE,
  formatPaymentMethod,
  formatPeso,
  getCart,
  getCartLines,
  getCartSubtotal,
  getProducts,
  placeOrder,
} from '../../data/shop';
import type { Order, PaymentMethod, Product } from '../../types/entities';
import '../../styles/capstone/customer.css';
import '../shop/shop.css';
import './checkout.css';

const STORAGE_ERROR = 'Your order could not be saved in this browser.';
const UNAVAILABLE_ERROR =
  'Some items are no longer available in that quantity. Return to the shop and update your cart.';

export default function CheckoutPage() {
  const { session } = useAuth();
  const [products] = useState<Product[]>(() => getProducts());
  const [cart] = useState(() => getCart());
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('Cash on Delivery');
  const [error, setError] = useState<string | null>(null);
  const submitLock = useRef(false);

  const lines = getCartLines(cart, products);
  const subtotal = getCartSubtotal(lines);
  const total = subtotal + DELIVERY_FEE;

  if (!session) return null;
  if (lines.length === 0 && !placedOrder) {
    return <Navigate to="/shop" replace />;
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current) return;

    const trimmedPhone = phone.trim();
    const trimmedAddress = address.trim();
    if (!trimmedPhone || !trimmedAddress) {
      setError('Phone number and delivery address are required.');
      return;
    }

    submitLock.current = true;
    const result = placeOrder({
      customerName: session.name,
      customerEmail: session.email,
      phone: trimmedPhone,
      address: trimmedAddress,
      note: note.trim(),
      paymentMethod,
      cart,
      products,
    });
    if (!result.ok) {
      submitLock.current = false;
      setError(
        result.reason === 'storage-error' ? STORAGE_ERROR : UNAVAILABLE_ERROR,
      );
      return;
    }

    setError(null);
    setPlacedOrder(result.order);
  };

  return (
    <div className="shop-page checkout-page">
      <nav
        className="custom-navbar navbar navbar-expand-md navbar-dark fixed-top"
        aria-label="Checkout"
      >
        <div className="container">
          <Link className="navbar-brand" to="/shop">
            DKAT Store<span>.</span>
          </Link>
          <ul className="custom-navbar-cta navbar-nav ms-auto mb-0 align-items-center">
            <li className="nav-item">
              <Link
                className="btn-shop-login"
                to="/shop"
                data-testid="checkout-back"
              >
                Back to Shop
              </Link>
            </li>
          </ul>
        </div>
      </nav>

      <main className="checkout-main">
        <div className="container">
          {placedOrder ? (
            <section
              className="checkout-confirmation"
              data-testid="order-confirmation"
              aria-labelledby="order-confirmation-heading"
            >
              <span className="checkout-confirmation-icon">
                <i className="bi bi-check-circle" aria-hidden="true" />
              </span>
              <h1 id="order-confirmation-heading">Order placed</h1>
              <p className="checkout-confirmation-lead">
                Order <strong data-testid="order-id">{placedOrder.id}</strong>{' '}
                is saved. Status:{' '}
                <span className="order-status" data-testid="order-status">
                  {placedOrder.status}
                </span>
                .
              </p>

              <ul className="checkout-summary-list">
                {placedOrder.items.map((item) => (
                  <li key={item.productId}>
                    <span>
                      {item.name} × {item.quantity}
                    </span>
                    <span>{formatPeso(item.lineTotal)}</span>
                  </li>
                ))}
              </ul>

              <dl className="checkout-totals">
                <div>
                  <dt>Subtotal</dt>
                  <dd data-testid="confirmation-subtotal">
                    {formatPeso(placedOrder.subtotal)}
                  </dd>
                </div>
                <div>
                  <dt>Delivery fee</dt>
                  <dd>{formatPeso(placedOrder.deliveryFee)}</dd>
                </div>
                <div className="checkout-total-row">
                  <dt>Total</dt>
                  <dd data-testid="confirmation-total">
                    {formatPeso(placedOrder.total)}
                  </dd>
                </div>
              </dl>

              <div className="checkout-confirmation-details">
                <p>
                  <strong>Payment:</strong>{' '}
                  {formatPaymentMethod(placedOrder.paymentMethod)}
                </p>
                <p>
                  <strong>Deliver to:</strong> {placedOrder.address}
                </p>
                <p>
                  <strong>Phone:</strong> {placedOrder.phone}
                </p>
                {placedOrder.note ? (
                  <p>
                    <strong>Note:</strong> {placedOrder.note}
                  </p>
                ) : null}
              </div>

              <div className="checkout-confirmation-actions">
                <Link
                  className="btn-shop-now"
                  to="/shop"
                  data-testid="continue-shopping"
                >
                  Continue Shopping
                </Link>
                <Link
                  className="btn-shop-secondary"
                  to="/orders"
                  data-testid="view-orders"
                >
                  View My Orders
                </Link>
              </div>
            </section>
          ) : (
            <>
              <header className="checkout-header">
                <span className="shop-eyebrow">
                  <i className="bi bi-bag-check" aria-hidden="true" />
                  Secure demo checkout
                </span>
                <h1 id="checkout-heading">Checkout</h1>
                <p className="checkout-copy">
                  Review your order and enter delivery details. Payment is
                  simulated in this demo.
                </p>
              </header>

              {error ? (
                <div
                  className="alert alert-danger"
                  role="alert"
                  data-testid="checkout-error"
                >
                  {error}
                </div>
              ) : null}

              <div className="checkout-layout">
                <form className="checkout-form" onSubmit={handleSubmit}>
                  <div className="checkout-card">
                    <h2>Delivery details</h2>
                    <div className="checkout-account">
                      <div>
                        <span className="checkout-label">Name</span>
                        <span data-testid="checkout-name">{session.name}</span>
                      </div>
                      <div>
                        <span className="checkout-label">Email</span>
                        <span data-testid="checkout-email">
                          {session.email}
                        </span>
                      </div>
                    </div>

                    <div className="checkout-field">
                      <label htmlFor="checkout-phone">Phone number</label>
                      <input
                        id="checkout-phone"
                        name="phone"
                        type="tel"
                        required
                        autoComplete="tel"
                        value={phone}
                        onChange={(event) => {
                          setPhone(event.target.value);
                          setError(null);
                        }}
                        data-testid="checkout-phone"
                      />
                    </div>

                    <div className="checkout-field">
                      <label htmlFor="checkout-address">Delivery address</label>
                      <textarea
                        id="checkout-address"
                        name="address"
                        rows={3}
                        required
                        autoComplete="street-address"
                        value={address}
                        onChange={(event) => {
                          setAddress(event.target.value);
                          setError(null);
                        }}
                        data-testid="checkout-address"
                      />
                    </div>

                    <div className="checkout-field">
                      <label htmlFor="checkout-note">
                        Order note{' '}
                        <span className="checkout-optional">(optional)</span>
                      </label>
                      <textarea
                        id="checkout-note"
                        name="note"
                        rows={2}
                        value={note}
                        onChange={(event) => {
                          setNote(event.target.value);
                          setError(null);
                        }}
                        data-testid="checkout-note"
                      />
                    </div>

                    <fieldset className="checkout-payment">
                      <legend>Payment method</legend>
                      <label className="checkout-radio">
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="Cash on Delivery"
                          checked={paymentMethod === 'Cash on Delivery'}
                          onChange={() => setPaymentMethod('Cash on Delivery')}
                          data-testid="payment-cod"
                        />
                        Cash on Delivery
                      </label>
                      <label className="checkout-radio">
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="GCash"
                          checked={paymentMethod === 'GCash'}
                          onChange={() => setPaymentMethod('GCash')}
                          data-testid="payment-gcash"
                        />
                        GCash (demo only)
                      </label>
                      <p className="checkout-hint">
                        Demo only. No real payment is processed.
                      </p>
                    </fieldset>
                  </div>

                  <button
                    type="submit"
                    className="btn-place-order"
                    data-testid="place-order"
                  >
                    Place Order
                  </button>
                </form>

                <aside
                  className="checkout-summary"
                  aria-labelledby="order-summary-heading"
                  data-testid="checkout-summary"
                >
                  <div className="checkout-card">
                    <h2 id="order-summary-heading">Order summary</h2>
                    <ul className="checkout-summary-list">
                      {lines.map(({ product, quantity, lineTotal }) => (
                        <li key={product.id}>
                          <span>
                            {product.name} × {quantity}
                          </span>
                          <span>{formatPeso(lineTotal)}</span>
                        </li>
                      ))}
                    </ul>
                    <dl className="checkout-totals">
                      <div>
                        <dt>Subtotal</dt>
                        <dd data-testid="checkout-subtotal">
                          {formatPeso(subtotal)}
                        </dd>
                      </div>
                      <div>
                        <dt>Delivery fee</dt>
                        <dd data-testid="checkout-delivery-fee">
                          {formatPeso(DELIVERY_FEE)}
                        </dd>
                      </div>
                      <div className="checkout-total-row">
                        <dt>Total</dt>
                        <dd data-testid="checkout-total">
                          {formatPeso(total)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </aside>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
