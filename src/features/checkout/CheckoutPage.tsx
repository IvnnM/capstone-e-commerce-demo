import {
  lazy,
  Suspense,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import type { PinPoint } from '../../components/maps/PinPickerMap';
import { citiesByProvince, getServiceCity, SERVICE_CITIES } from '../../data/cities';
import {
  findMunicipalityAt,
  loadAllProvinces,
  type MunicipalityHit,
} from '../../data/geo';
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
import type { Order, PaymentMethod, Product, Province, ServiceCity } from '../../types/entities';
import '../../styles/capstone/customer.css';
import '../shop/shop.css';
import './checkout.css';

const PinPickerMap = lazy(() => import('../../components/maps/PinPickerMap'));

const STORAGE_ERROR = 'Your order could not be saved in this browser.';
const UNAVAILABLE_ERROR =
  'Some items are no longer available in that quantity. Return to the shop and update your cart.';
const NO_CITY_ERROR = 'Select a city before placing your order.';
const NON_SERVICE_ERROR =
  'Delivery point must be inside one of the listed service cities.';
const OUTSIDE_ERROR =
  'Delivery point must be inside the service area (Batangas, Cavite, Laguna, Quezon, or Rizal).';

type LocationResolution =
  | {
      kind: 'valid';
      cityId: string;
      cityName: string;
      province: Province;
    }
  | { kind: 'invalid'; reason: 'outside' | 'non-service' }
  | null;

export default function CheckoutPage() {
  const { session } = useAuth();
  const [products] = useState<Product[]>(() => getProducts());
  const [cart] = useState(() => getCart());
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [selectedCityId, setSelectedCityId] = useState('');
  const [pin, setPin] = useState<PinPoint | null>(null);
  const [locationResolution, setLocationResolution] =
    useState<LocationResolution>(null);
  const [cityError, setCityError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(''); // For exact location search
  const [geoStatus, setGeoStatus] = useState<'idle' | 'locating' | 'error'>('idle'); // For geolocation button
  const [centerToken, setCenterToken] = useState(0);
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('Cash on Delivery');
  const [error, setError] = useState<string | null>(null);
  const submitLock = useRef(false);
  const citySelectRef = useRef<HTMLSelectElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const cityGroups = useMemo(() => citiesByProvince(), []);

  const lines = getCartLines(cart, products);
  const subtotal = getCartSubtotal(lines);
  const total = subtotal + DELIVERY_FEE;
  const selectedCity = selectedCityId
    ? getServiceCity(selectedCityId) ?? null
    : null;
  const detailsError = error === 'Phone number and delivery address are required.';
  const pinSummary =
    pin && locationResolution?.kind === 'valid'
      ? `${locationResolution.cityName}, ${locationResolution.province} · ${pin.latitude.toFixed(5)}, ${pin.longitude.toFixed(5)}`
      : 'No delivery point selected';

  if (!session) return null;
  if (lines.length === 0 && !placedOrder) {
    return <Navigate to="/shop" replace />;
  }

  const handleCityChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const city = getServiceCity(event.target.value);
    if (!city) return;
    setSelectedCityId(city.id);
    setPin({ latitude: city.latitude, longitude: city.longitude });
    setLocationResolution({
      kind: 'valid',
      cityId: city.id,
      cityName: city.name,
      province: city.province,
    });
    setCityError(null);
    setError(null);
    setCenterToken((value) => value + 1);
  };

  const handlePinChange = (latitude: number, longitude: number) => {
    setPin({ latitude, longitude });
    setError(null);
  };

  const handleCityResolved = (hit: MunicipalityHit | null) => {
    if (hit?.isServiceCity && hit.serviceCityId) {
      const city = getServiceCity(hit.serviceCityId);
      if (city) {
        setSelectedCityId(city.id);
        setLocationResolution({
          kind: 'valid',
          cityId: city.id,
          cityName: city.name,
          province: city.province,
        });
        setCityError(null);
        return;
      }
    }
    setLocationResolution({
      kind: 'invalid',
      reason: hit ? 'non-service' : 'outside',
    });
    setCityError(hit ? NON_SERVICE_ERROR : OUTSIDE_ERROR);
  };

  const applyServiceCity = (city: ServiceCity) => {
    setSelectedCityId(city.id);
    setPin({ latitude: city.latitude, longitude: city.longitude });
    setLocationResolution({
      kind: 'valid',
      cityId: city.id,
      cityName: city.name,
      province: city.province,
    });
    setCityError(null);
    setCenterToken((value) => value + 1);
  };

  const handleSearchSubmit = () => {
    const query = searchQuery.trim();
    if (!query) return;
    const normalized = query.toLowerCase();
    const match = SERVICE_CITIES.find(
      (city) => city.name.toLowerCase() === normalized,
    );
    if (!match) {
      setCityError(`No service city matches "${query}".`);
      return;
    }
    applyServiceCity(match);
    setSearchQuery('');
  };

  const handleUseCurrentLocation = () => {
    if (!('geolocation' in navigator)) {
      setCityError('Geolocation is not supported by this browser.');
      return;
    }
    setGeoStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGeoStatus('idle');
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        void (async () => {
          await loadAllProvinces();
          const hit = findMunicipalityAt(lat, lng);
          setPin({ latitude: lat, longitude: lng });
          handleCityResolved(hit);
        })();
      },
      () => {
        setGeoStatus('idle');
        setCityError('Could not get your current location.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current) return;

    const city = selectedCity;
    if (!city || !selectedCityId) {
      setCityError(NO_CITY_ERROR);
      setError(null);
      citySelectRef.current?.focus();
      return;
    }
    if (!pin || locationResolution?.kind !== 'valid') {
      const message =
        locationResolution?.kind === 'invalid'
          ? locationResolution.reason === 'outside'
            ? OUTSIDE_ERROR
            : NON_SERVICE_ERROR
          : cityError ?? NO_CITY_ERROR;
      setCityError(message);
      setError(null);
      citySelectRef.current?.focus();
      return;
    }

    const trimmedPhone = phone.trim();
    const trimmedAddress = address.trim();
    if (!trimmedPhone || !trimmedAddress) {
      setError('Phone number and delivery address are required.');
      phoneInputRef.current?.focus();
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
      city: city.name,
      province: city.province,
      latitude: pin.latitude,
      longitude: pin.longitude,
    });
    if (!result.ok) {
      submitLock.current = false;
      if (result.reason === 'invalid-location') {
        setCityError(NON_SERVICE_ERROR);
        citySelectRef.current?.focus();
        return;
      }
      setError(
        result.reason === 'storage-error' ? STORAGE_ERROR : UNAVAILABLE_ERROR,
      );
      return;
    }

    setError(null);
    setCityError(null);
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
                  <strong>City:</strong>{' '}
                  <span data-testid="confirmation-city">
                    {placedOrder.city}
                  </span>
                </p>
                <p>
                  <strong>Province:</strong>{' '}
                  <span data-testid="confirmation-province">
                    {placedOrder.province}
                  </span>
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
                <form
                  className="checkout-form"
                  onSubmit={handleSubmit}
                  noValidate
                >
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
                        ref={phoneInputRef}
                        name="phone"
                        type="tel"
                        required
                        autoComplete="tel"
                        value={phone}
                        onChange={(event) => {
                          setPhone(event.target.value);
                          setError(null);
                        }}
                        aria-invalid={detailsError ? 'true' : undefined}
                        aria-describedby={detailsError ? 'checkout-error' : undefined}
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
                        aria-invalid={detailsError ? 'true' : undefined}
                        aria-describedby={detailsError ? 'checkout-error' : undefined}
                        data-testid="checkout-address"
                      />
                    </div>

                    <div className="checkout-field">
                      <label htmlFor="checkout-city">City</label>
                      <select
                        id="checkout-city"
                        ref={citySelectRef}
                        name="city"
                        required
                        value={selectedCityId}
                        onChange={handleCityChange}
                        aria-describedby={
                          cityError ? 'checkout-city-error' : undefined
                        }
                        aria-invalid={cityError ? 'true' : undefined}
                        data-testid="checkout-city"
                      >
                        <option value="" disabled>
                          Select a city
                        </option>
                        {cityGroups.map(({ province, cities }) => (
                          <optgroup key={province} label={province}>
                            {cities.map((city) => (
                              <option key={city.id} value={city.id}>
                                {city.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      {cityError ? (
                        <p
                          id="checkout-city-error"
                          className="checkout-city-error alert alert-danger"
                          role="alert"
                          data-testid="checkout-city-error"
                        >
                          {cityError}
                        </p>
                      ) : null}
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

                  <div className="checkout-card checkout-pin-card">
                    <div className="checkout-pin-heading">
                      <h2>Delivery pin</h2>
                      <span className="checkout-pin-region">
                        Region IV-A
                      </span>
                    </div>
                    <p className="checkout-pin-copy">
                      Pick a city or click and drag the pin on the map. The
                      pin must stay inside one of the 20 listed service cities.
                    </p>
                    <div className="checkout-pin-actions">
                      <div className="checkout-pin-search">
                        <input
                          type="text"
                          placeholder="Search a service city (e.g., Lipa City)"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSearchSubmit();
                          }}
                          data-testid="checkout-pin-search"
                          aria-label="Search service city"
                        />
                        <button
                          type="button"
                          data-testid="checkout-pin-search-submit"
                          onClick={handleSearchSubmit}
                        >
                          Search
                        </button>
                      </div>
                      <button
                        type="button"
                        data-testid="checkout-pin-use-location"
                        onClick={handleUseCurrentLocation}
                        disabled={geoStatus === 'locating'}
                        aria-live="polite"
                      >
                        {geoStatus === 'locating' ? 'Locating…' : 'Use my current location'}
                      </button>
                    </div>
                    <Suspense
                      fallback={
                        <div
                          className="checkout-pin-loading"
                          role="status"
                        >
                          Loading delivery map…
                        </div>
                      }
                    >
                      <PinPickerMap
                        selectedCity={selectedCity}
                        centerToken={centerToken}
                        pin={pin}
                        onPinChange={handlePinChange}
                        onCityResolved={handleCityResolved}
                      />
                    </Suspense>
                    <p
                      className="checkout-pin-summary"
                      data-testid="checkout-pin-summary"
                      aria-live="polite"
                    >
                      {pinSummary}
                    </p>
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
