import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { LogoutDialog } from '../../components/LogoutDialog';
import { Modal } from '../../components/Modal';
import { RoleSwitch } from '../../components/RoleSwitch';
import {
  addToCart,
  formatPeso,
  getCart,
  getCartCount,
  getCartLines,
  getCartSubtotal,
  getProducts,
  removeFromCart,
  saveCart,
  updateCartQuantity,
} from '../../data/shop';
import type { Product } from '../../types/entities';
import '../../styles/capstone/customer.css';
import './shop.css';

const CART_SAVE_ERROR = 'Your cart could not be saved in this browser.';

/**
 * Customer storefront catalog. Guests and Customers browse seeded products,
 * manage a local cart, and head to checkout. Logout mirrors the mmc demo flow:
 * confirm, wipe demo data, restore seed, sign out, land on guest /shop.
 */
export default function ShopPage() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>(() => getProducts());
  const [cart, setCart] = useState(() => getCart());
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [showCart, setShowCart] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const cartLines = getCartLines(cart, products);
  const cartCount = getCartCount(cart);
  const subtotal = getCartSubtotal(cartLines);

  const selectedProductInCart = selectedProduct
    ? (cart.find((item) => item.productId === selectedProduct.id)?.quantity ?? 0)
    : 0;
  const maxAdd = selectedProduct
    ? Math.max(0, selectedProduct.stock - selectedProductInCart)
    : 0;

  const closeLogoutConfirm = () => setShowLogoutConfirm(false);
  const confirmLogout = () => {
    setShowLogoutConfirm(false);
    logout();
    setCart([]);
    setProducts(getProducts());
    setNotice(null);
    navigate('/shop', { replace: true });
  };

  const openProduct = (product: Product) => {
    setSelectedProduct(product);
    setQuantity(1);
    setCartError(null);
    setNotice(null);
  };

  const closeProduct = () => {
    setSelectedProduct(null);
    setCartError(null);
  };

  const openCart = () => {
    setShowCart(true);
    setCartError(null);
    setNotice(null);
  };

  const closeCart = () => {
    setShowCart(false);
    setCartError(null);
  };

  const handleAddToCart = () => {
    if (!selectedProduct) return;
    const nextCart = addToCart(cart, selectedProduct.id, quantity, products);
    if (!nextCart) {
      setCartError('Requested quantity is not available.');
      return;
    }
    if (!saveCart(nextCart)) {
      setCartError(CART_SAVE_ERROR);
      return;
    }
    const addedName = selectedProduct.name;
    const addedQuantity = quantity;
    setCart(nextCart);
    setSelectedProduct(null);
    setNotice(`Added ${addedQuantity} × ${addedName} to your cart.`);
  };

  const handleQuantityChange = (productId: string, rawValue: string) => {
    const parsed = Number.parseInt(rawValue, 10);
    if (Number.isNaN(parsed)) return;
    const nextCart = updateCartQuantity(cart, productId, parsed, products);
    if (!nextCart) return;
    if (!saveCart(nextCart)) {
      setCartError(CART_SAVE_ERROR);
      return;
    }
    setCart(nextCart);
    setCartError(null);
  };

  const handleRemove = (productId: string) => {
    const nextCart = removeFromCart(cart, productId);
    if (!saveCart(nextCart)) {
      setCartError(CART_SAVE_ERROR);
      return;
    }
    setCart(nextCart);
    setCartError(null);
  };

  const handleCheckout = () => {
    setShowCart(false);
    if (!session) {
      navigate('/login?next=%2Fcheckout');
      return;
    }
    navigate('/checkout');
  };

  return (
    <div className="shop-page">
      <nav
        className="custom-navbar navbar navbar-expand-md navbar-dark fixed-top"
        aria-label="Customer storefront"
      >
        <div className="container">
          <Link className="navbar-brand" to="/shop">
            DKAT Store<span>.</span>
          </Link>

          <ul className="custom-navbar-cta navbar-nav ms-auto mb-0 align-items-center">
            <li className="nav-item">
              <button
                type="button"
                className="btn-shop-cart"
                onClick={openCart}
                data-testid="cart-button"
              >
                <i className="bi bi-cart3 me-1" aria-hidden="true" />
                My Cart
                <span className="cart-badge" data-testid="cart-count">
                  {cartCount}
                </span>
              </button>
            </li>
            {session ? (
              <>
                <li className="nav-item">
                  <span
                    className="signed-in-identity"
                    data-testid="signed-in-user"
                  >
                    <i
                      className="bi bi-person-circle me-1"
                      aria-hidden="true"
                    />
                    <span>{session.name}</span>
                    <span className="identity-role">{session.role}</span>
                  </span>
                </li>
                <li className="nav-item">
                  <RoleSwitch />
                </li>
                <li className="nav-item">
                  <button
                    type="button"
                    className="btn-shop-logout"
                    onClick={() => setShowLogoutConfirm(true)}
                    data-testid="logout"
                  >
                    <i
                      className="bi bi-box-arrow-right me-1"
                      aria-hidden="true"
                    />
                    Logout
                  </button>
                </li>
              </>
            ) : (
              <li className="nav-item">
                <Link
                  className="btn-shop-login"
                  to="/login"
                  data-testid="shop-login"
                >
                  <i
                    className="bi bi-box-arrow-in-right me-1"
                    aria-hidden="true"
                  />
                  Login
                </Link>
              </li>
            )}
          </ul>
        </div>
      </nav>

      <main className="shop-main">
        <div className="container">
          <header className="shop-catalog-header">
            <span className="shop-eyebrow">
              <i className="bi bi-bag" aria-hidden="true" />
              Customer storefront
            </span>
            <h1 id="shop-heading">Shop</h1>
            <p className="shop-catalog-copy">
              Browse pool chemicals and supplies. Select a product to choose a
              quantity and add it to your cart.
            </p>
          </header>

          {notice ? (
            <p className="shop-notice" role="status" data-testid="shop-notice">
              {notice}
            </p>
          ) : null}

          <div className="product-grid" data-testid="product-grid">
            {products.map((product) => (
              <article
                className="product-card"
                key={product.id}
                data-testid={`product-card-${product.id}`}
              >
                <div className="product-image-wrap">
                  <img src={product.image} alt={product.name} />
                </div>
                <div className="product-card-body">
                  <h2 className="product-name">{product.name}</h2>
                  <p className="product-description">{product.description}</p>
                  <div className="product-meta">
                    <span
                      className="product-price"
                      data-testid={`product-price-${product.id}`}
                    >
                      {formatPeso(product.price)}
                    </span>
                    <span
                      className={`product-stock ${
                        product.stock > 0 ? 'in-stock' : 'out-of-stock'
                      }`}
                      data-testid={`product-stock-${product.id}`}
                    >
                      {product.stock > 0
                        ? `In stock: ${product.stock}`
                        : 'Out of stock'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-product-view"
                    onClick={() => openProduct(product)}
                    data-testid={`view-product-${product.id}`}
                  >
                    View product
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </main>

      {selectedProduct ? (
        <Modal
          title={selectedProduct.name}
          onClose={closeProduct}
          size="lg"
          footer={
            <>
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={closeProduct}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-shop-primary"
                onClick={handleAddToCart}
                disabled={maxAdd <= 0}
                data-testid="add-to-cart"
              >
                Add to Cart
              </button>
            </>
          }
        >
          <div className="product-modal">
            <img
              className="product-modal-image"
              src={selectedProduct.image}
              alt={selectedProduct.name}
            />
            <p className="product-modal-description">
              {selectedProduct.description}
            </p>
            <p className="product-modal-meta">
              <strong>{formatPeso(selectedProduct.price)}</strong> · In stock:{' '}
              {selectedProduct.stock}
              {selectedProductInCart > 0
                ? ` (${selectedProductInCart} in cart)`
                : ''}
            </p>
            {cartError ? (
              <div
                className="alert alert-danger"
                role="alert"
                data-testid="cart-error"
              >
                {cartError}
              </div>
            ) : null}
            {maxAdd > 0 ? (
              <div className="product-quantity">
                <label htmlFor="product-quantity">Quantity</label>
                <div className="quantity-stepper">
                  <button
                    type="button"
                    className="quantity-btn"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                    disabled={quantity <= 1}
                  >
                    −
                  </button>
                  <input
                    id="product-quantity"
                    type="number"
                    min={1}
                    max={maxAdd}
                    value={quantity}
                    onChange={(event) => {
                      const parsed = Number.parseInt(event.target.value, 10);
                      if (Number.isNaN(parsed)) return;
                      setQuantity(Math.min(maxAdd, Math.max(1, parsed)));
                    }}
                    data-testid="product-quantity"
                  />
                  <button
                    type="button"
                    className="quantity-btn"
                    aria-label="Increase quantity"
                    onClick={() =>
                      setQuantity((current) => Math.min(maxAdd, current + 1))
                    }
                    disabled={quantity >= maxAdd}
                  >
                    +
                  </button>
                </div>
                <p className="product-modal-total">
                  Line total:{' '}
                  <strong data-testid="product-line-total">
                    {formatPeso(selectedProduct.price * quantity)}
                  </strong>
                </p>
              </div>
            ) : (
              <p data-testid="stock-limit">
                {selectedProduct.stock === 0
                  ? 'This product is out of stock.'
                  : 'All available stock is already in your cart.'}
              </p>
            )}
          </div>
        </Modal>
      ) : null}

      {showCart ? (
        <Modal
          title="Your Shopping Cart"
          onClose={closeCart}
          size="xl"
          footer={
            <>
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={closeCart}
              >
                Close
              </button>
              <button
                type="button"
                className="btn btn-shop-primary"
                onClick={handleCheckout}
                disabled={cartLines.length === 0}
                data-testid="proceed-to-checkout"
              >
                Proceed to Checkout
              </button>
            </>
          }
        >
          {cartError ? (
            <div
              className="alert alert-danger"
              role="alert"
              data-testid="cart-error"
            >
              {cartError}
            </div>
          ) : null}
          {cartLines.length === 0 ? (
            <p className="cart-empty" data-testid="cart-empty">
              Your cart is empty.
            </p>
          ) : (
            <>
              <ul className="cart-list">
                {cartLines.map(({ product, quantity: lineQuantity, lineTotal }) => (
                  <li
                    className="cart-line"
                    key={product.id}
                    data-testid={`cart-line-${product.id}`}
                  >
                    <img
                      className="cart-line-image"
                      src={product.image}
                      alt=""
                    />
                    <div className="cart-line-info">
                      <span className="cart-line-name">{product.name}</span>
                      <span className="cart-line-unit">
                        {formatPeso(product.price)} each
                      </span>
                      <label className="cart-line-qty">
                        <span className="visually-hidden">
                          Quantity for {product.name}
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={product.stock}
                          value={lineQuantity}
                          onChange={(event) =>
                            handleQuantityChange(product.id, event.target.value)
                          }
                          data-testid={`cart-qty-${product.id}`}
                        />
                      </label>
                    </div>
                    <span
                      className="cart-line-total"
                      data-testid={`cart-line-total-${product.id}`}
                    >
                      {formatPeso(lineTotal)}
                    </span>
                    <button
                      type="button"
                      className="btn-cart-remove"
                      onClick={() => handleRemove(product.id)}
                      aria-label={`Remove ${product.name}`}
                      data-testid={`cart-remove-${product.id}`}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <div className="cart-summary-row">
                <span>Subtotal</span>
                <strong data-testid="cart-subtotal">
                  {formatPeso(subtotal)}
                </strong>
              </div>
            </>
          )}
        </Modal>
      ) : null}

      {showLogoutConfirm ? (
        <LogoutDialog onCancel={closeLogoutConfirm} onConfirm={confirmLogout} />
      ) : null}
    </div>
  );
}
