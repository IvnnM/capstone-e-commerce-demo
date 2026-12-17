import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { LogoutDialog } from '../../components/LogoutDialog';
import { RoleSwitch } from '../../components/RoleSwitch';
import '../../styles/capstone/personnel.css';
import './dashboard.css';

/**
 * Personnel placeholder screen. Uses the real CAPSTONE personnel page look
 * (#003366 header, #023a4a sidebar, #eff2f1 body) while management modules
 * arrive in later specs. Logout follows the mmc confirm-and-reset flow.
 */
export default function DashboardPage() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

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
    navigate('/login', { replace: true });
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
              The personnel management modules arrive in a later slice. This
              placeholder confirms the Personnel role is signed in using the
              real personnel page styling.
            </p>
            <p className="dashboard-signed-in">
              Signed in as {session.name} ({session.role})
            </p>
            <p className="dashboard-email">{session.email}</p>
          </section>
        </main>
      </div>

      {showLogoutConfirm ? (
        <LogoutDialog onCancel={closeLogoutConfirm} onConfirm={confirmLogout} />
      ) : null}
    </div>
  );
}
