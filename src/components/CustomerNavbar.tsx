import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { LogoutDialog } from './LogoutDialog';
import { RoleSwitch } from './RoleSwitch';

const DESKTOP_QUERY = '(min-width: 1200px)';

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(
    () => window.matchMedia(DESKTOP_QUERY).matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia(DESKTOP_QUERY);
    const handleChange = () => setIsDesktop(mediaQuery.matches);
    handleChange();
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return isDesktop;
}

interface CustomerNavbarProps {
  ariaLabel?: string;
  cartCount?: number;
  onOpenCart?: () => void;
  onAfterLogout?: () => void;
}

/**
 * Shared customer storefront chrome for Shop and Orders. Signed-in Customers
 * get Shop + My Orders links and their account controls; guests only see My
 * Cart and Login. Below 1200px the signed-in header collapses into a compact
 * bar with a menu panel so the fixed header never wraps or covers content.
 * Logout confirms, resets demo data, and returns to guest /shop.
 */
export function CustomerNavbar({
  ariaLabel = 'Customer storefront',
  cartCount,
  onOpenCart,
  onAfterLogout,
}: CustomerNavbarProps) {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isDesktop = useIsDesktop();
  const navRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const isShop = location.pathname === '/shop';
  const isOrders = location.pathname === '/orders';
  const isCustomer = session?.role === 'Customer';

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (isDesktop) setMenuOpen(false);
  }, [isDesktop]);

  useEffect(() => {
    if (!menuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [menuOpen]);

  const closeLogoutConfirm = () => setShowLogoutConfirm(false);
  const confirmLogout = () => {
    setShowLogoutConfirm(false);
    logout();
    onAfterLogout?.();
    navigate('/shop', { replace: true });
  };
  const openLogoutConfirm = () => {
    setMenuOpen(false);
    setShowLogoutConfirm(true);
  };

  const cartButton = onOpenCart ? (
    <button
      type="button"
      className="btn-shop-cart"
      onClick={onOpenCart}
      data-testid="cart-button"
    >
      <i className="bi bi-cart3 me-1" aria-hidden="true" />
      My Cart
      <span className="cart-badge" data-testid="cart-count">
        {cartCount ?? 0}
      </span>
    </button>
  ) : null;

  const customerLinks = isCustomer ? (
    <>
      <Link
        className={`shop-nav-link${isShop ? ' active' : ''}`}
        to="/shop"
        aria-current={isShop ? 'page' : undefined}
        onClick={() => setMenuOpen(false)}
        data-testid="shop-link"
      >
        <i className="bi bi-shop me-1" aria-hidden="true" />
        Shop
      </Link>
      <Link
        className={`shop-nav-link${isOrders ? ' active' : ''}`}
        to="/orders"
        aria-current={isOrders ? 'page' : undefined}
        onClick={() => setMenuOpen(false)}
        data-testid="my-orders-link"
      >
        <i className="bi bi-receipt me-1" aria-hidden="true" />
        My Orders
      </Link>
    </>
  ) : null;

  return (
    <>
      <nav
        className="custom-navbar customer-navbar navbar navbar-expand-md navbar-dark fixed-top"
        aria-label={ariaLabel}
        ref={navRef}
      >
        <div className="container">
          <Link
            className="navbar-brand"
            to="/shop"
            onClick={() => setMenuOpen(false)}
          >
            DKAT Store<span>.</span>
          </Link>

          {isDesktop ? (
            <>
              {isCustomer ? (
                <div className="customer-nav-links">{customerLinks}</div>
              ) : null}

              <ul className="custom-navbar-cta navbar-nav ms-auto mb-0 align-items-center">
                {cartButton ? <li className="nav-item">{cartButton}</li> : null}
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
                      <RoleSwitch className="customer-role-switch" />
                    </li>
                    <li className="nav-item">
                      <button
                        type="button"
                        className="btn-shop-logout"
                        onClick={openLogoutConfirm}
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
            </>
          ) : (
            <div className="customer-mobile-actions">
              {cartButton}
              {session ? (
                <button
                  type="button"
                  className="btn-shop-menu"
                  ref={menuButtonRef}
                  aria-expanded={menuOpen}
                  aria-controls="customer-mobile-menu"
                  onClick={() => setMenuOpen((open) => !open)}
                  data-testid="customer-menu-button"
                >
                  <i
                    className={`bi ${menuOpen ? 'bi-x-lg' : 'bi-list'} me-1`}
                    aria-hidden="true"
                  />
                  {menuOpen ? 'Close' : 'Menu'}
                </button>
              ) : (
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
              )}
            </div>
          )}
        </div>

        {!isDesktop && menuOpen && session ? (
          <div
            className="customer-mobile-menu"
            id="customer-mobile-menu"
            data-testid="customer-mobile-menu"
          >
            {isCustomer ? (
              <div className="customer-nav-links customer-mobile-links">
                {customerLinks}
              </div>
            ) : null}
            <div className="customer-mobile-account">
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
              <RoleSwitch />
              <button
                type="button"
                className="btn-shop-logout"
                onClick={openLogoutConfirm}
                data-testid="logout"
              >
                <i
                  className="bi bi-box-arrow-right me-1"
                  aria-hidden="true"
                />
                Logout
              </button>
            </div>
          </div>
        ) : null}
      </nav>

      {showLogoutConfirm ? (
        <LogoutDialog onCancel={closeLogoutConfirm} onConfirm={confirmLogout} />
      ) : null}
    </>
  );
}
