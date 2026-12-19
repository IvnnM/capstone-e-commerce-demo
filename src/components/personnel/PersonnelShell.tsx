import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { LogoutDialog } from '../LogoutDialog';
import { RoleSwitch } from '../RoleSwitch';
import '../../styles/capstone/personnel.css';
import './personnel-shell.css';

interface PersonnelShellProps {
  children: ReactNode;
}

const NAV_ITEMS = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: 'bi-speedometer2',
    testId: 'nav-dashboard',
    end: true,
  },
  {
    to: '/dashboard/products',
    label: 'Products',
    icon: 'bi-box-seam',
    testId: 'nav-products',
    end: false,
  },
  {
    to: '/dashboard/transactions',
    label: 'Transactions',
    icon: 'bi-receipt',
    testId: 'nav-transactions',
    end: false,
  },
  {
    to: '/dashboard/route',
    label: 'Route Optimization',
    icon: 'bi-map',
    testId: 'nav-route',
    end: false,
  },
] as const;

/**
 * Shared CAPSTONE personnel chrome (#003366 header, #023a4a sidebar,
 * #eff2f1 body) with profile, role switch, logout/reset flow, and the
 * persistent module navigation for every /dashboard/* screen.
 */
export function PersonnelShell({ children }: PersonnelShellProps) {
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
    navigate('/shop', { replace: true });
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
          aria-label="Personnel navigation"
          data-testid="personnel-sidebar"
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
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                data-testid={item.testId}
                className={({ isActive }) =>
                  `sidebar-item${isActive ? ' active' : ''}`
                }
              >
                <i className={`bi ${item.icon}`} aria-hidden="true" />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </aside>

        <main className="personnel-main">{children}</main>
      </div>

      {showLogoutConfirm ? (
        <LogoutDialog onCancel={closeLogoutConfirm} onConfirm={confirmLogout} />
      ) : null}
    </div>
  );
}
