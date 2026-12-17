import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { homeForRole } from '../auth/roles';

export default function NotFound() {
  const { session } = useAuth();
  const target = session ? homeForRole(session.role) : '/';
  const linkLabel = session
    ? session.role === 'Customer'
      ? 'Back to Shop'
      : 'Back to Dashboard'
    : 'Back to home';

  return (
    <div className="not-found-page">
      <main className="not-found-card">
        <h1>Page not found</h1>
        <p>
          The page you requested does not exist in this demo. Use the link
          below to return to a working screen.
        </p>
        <Link to={target} className="not-found-link" data-testid="not-found-home">
          {linkLabel}
        </Link>
      </main>
    </div>
  );
}
