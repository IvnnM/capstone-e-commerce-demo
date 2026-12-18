import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { homeForRole } from '../auth/roles';
import type { Role } from '../types/entities';
import LandingPage from '../features/landing/LandingPage';

interface RequireRoleProps {
  role: Role;
  children: ReactNode;
}

/** Guards a role's screens in the routing layer, never in hidden buttons. */
export function RequireRole({ role, children }: RequireRoleProps) {
  const { session } = useAuth();

  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== role) {
    return <Navigate to={homeForRole(session.role)} replace />;
  }
  return <>{children}</>;
}

/** Public storefront for guests and Customers; Personnel go to dashboard. */
export function ShopGate({ children }: { children: ReactNode }) {
  const { session } = useAuth();

  if (session && session.role !== 'Customer') {
    return <Navigate to={homeForRole(session.role)} replace />;
  }
  return <>{children}</>;
}

/** Signed-in Customer screens; guests return here after login. */
function RequireCustomer({
  next,
  children,
}: {
  next: '/checkout' | '/orders';
  children: ReactNode;
}) {
  const { session } = useAuth();

  if (!session) {
    return (
      <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
    );
  }
  if (session.role !== 'Customer') {
    return <Navigate to={homeForRole(session.role)} replace />;
  }
  return <>{children}</>;
}

/** Checkout requires a Customer; guests return here after login. */
export function RequireCheckout({ children }: { children: ReactNode }) {
  return <RequireCustomer next="/checkout">{children}</RequireCustomer>;
}

/** Customer order history; guests return here after login. */
export function RequireOrders({ children }: { children: ReactNode }) {
  return <RequireCustomer next="/orders">{children}</RequireCustomer>;
}

/** Keeps signed-in users away from the login form. */
export function RedirectIfAuthed({ children }: { children: ReactNode }) {
  const { session } = useAuth();

  if (session) return <Navigate to={homeForRole(session.role)} replace />;
  return <>{children}</>;
}

/** Shows the public landing to guests; signed-in users go to their role home. */
export function LandingGate() {
  const { session } = useAuth();

  if (session) return <Navigate to={homeForRole(session.role)} replace />;
  return <LandingPage />;
}
