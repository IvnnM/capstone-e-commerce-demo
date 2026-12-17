import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { LogoutDialog } from '../../components/LogoutDialog';
import { RoleSwitch } from '../../components/RoleSwitch';
import '../../styles/capstone/customer.css';
import './shop.css';

/**
 * Customer placeholder screen. Uses the real CAPSTONE storefront chrome
 * (dark-blue gradient, Inter, DKAT Store. navbar) while the catalog, cart,
 * and checkout arrive in later specs. Logout mirrors the mmc demo flow:
 * confirm, wipe demo data, restore seed, sign out, land on /login.
 */
export default function ShopPage() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  if (!session) return null;

  const closeLogoutConfirm = () => setShowLogoutConfirm(false);
  const confirmLogout = () => {
    setShowLogoutConfirm(false);
    logout();
    navigate('/login', { replace: true });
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

          <ul className="custom-navbar-nav navbar-nav ms-auto mb-0 align-items-center">
            <li className="nav-item">
              <span className="nav-link active" aria-current="page">
                Home
              </span>
            </li>
            <li className="nav-item">
              <span className="nav-link">Shop</span>
            </li>
          </ul>

          <ul className="custom-navbar-cta navbar-nav ms-3 mb-0 align-items-center">
            <li className="nav-item">
              <span className="signed-in-identity" data-testid="signed-in-user">
                <i className="bi bi-person-circle me-1" aria-hidden="true" />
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
                <i className="bi bi-box-arrow-right me-1" aria-hidden="true" />
                Logout
              </button>
            </li>
          </ul>
        </div>
      </nav>

      <main className="shop-main">
        <div className="container">
          <section className="shop-placeholder-card" aria-labelledby="shop-heading">
            <span className="shop-eyebrow">
              <i className="bi bi-bag" aria-hidden="true" />
              Customer storefront
            </span>
            <h1 id="shop-heading">Shop</h1>
            <p className="shop-placeholder-copy">
              The DKAT Store catalog, cart, and checkout arrive in a later
              slice. This placeholder confirms the Customer role is signed in
              using the real storefront theme.
            </p>
            <div className="shop-account-line">
              <i className="bi bi-person-check" aria-hidden="true" />
              <span>
                Signed in as {session.name} ({session.role})
              </span>
            </div>
            <p className="shop-email">{session.email}</p>
          </section>
        </div>
      </main>

      {showLogoutConfirm ? (
        <LogoutDialog onCancel={closeLogoutConfirm} onConfirm={confirmLogout} />
      ) : null}
    </div>
  );
}
