import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  DEMO_ACCOUNTS,
  homeForRole,
  isRole,
  ROLE_OPTIONS,
} from '../../auth/roles';
import type { Role } from '../../types/entities';
import './login.css';

const GENERIC_ERROR =
  'Invalid credentials or role. Use one of the demo accounts listed below.';
const STORAGE_ERROR = 'Your session could not be saved in this browser.';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<Role | ''>('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitLock = useRef(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current) return;

    if (!isRole(role)) {
      setError(GENERIC_ERROR);
      return;
    }

    submitLock.current = true;
    const result = login(email, password, role);
    if (result === 'ok') {
      navigate(homeForRole(role), { replace: true });
      return;
    }

    submitLock.current = false;
    setError(result === 'storage-error' ? STORAGE_ERROR : GENERIC_ERROR);
  };

  const handleRoleInvalid = (event: FormEvent<HTMLSelectElement>) => {
    event.preventDefault();
    setError(GENERIC_ERROR);
  };

  const describedBy = error ? 'login-error' : undefined;

  return (
    <div className="login-page">
      <div className="login-container shadow-lg">
        <Link to="/" className="back-button" data-testid="login-back">
          <i className="bi bi-arrow-left" aria-hidden="true" />
          Back
        </Link>
        <br />
        <h2 className="text-center">Login</h2>

        {error ? (
          <div
            id="login-error"
            className="alert alert-danger"
            role="alert"
            data-testid="login-error"
          >
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="login-role">Role:</label>
            <select
              id="login-role"
              name="role"
              required
              value={role}
              onChange={(event) => {
                const next = event.target.value;
                setRole(isRole(next) ? next : '');
                setError(null);
              }}
              onInvalid={handleRoleInvalid}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy}
              data-testid="login-role"
            >
              <option value="" disabled>
                Select your role
              </option>
              {ROLE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="login-email">Email Address:</label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy}
              data-testid="login-email"
            />
          </div>

          <div className="form-group">
            <label htmlFor="login-password">Password:</label>
            <div className="password-container">
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError(null);
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
                data-testid="login-password"
              />
              <button
                type="button"
                className="password-toggle"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((previous) => !previous)}
                data-testid="login-toggle-password"
              >
                <i
                  className={showPassword ? 'bi bi-eye-slash' : 'bi bi-eye'}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <div className="form-group">
            <button
              type="submit"
              className="btn-login"
              data-testid="login-submit"
            >
              Login
            </button>
          </div>
        </form>
      </div>

      <aside
        className="demo-accounts"
        aria-labelledby="demo-accounts-heading"
        data-testid="demo-accounts"
      >
        <h3 id="demo-accounts-heading">Demo accounts</h3>
        <p className="demo-accounts-hint">
          Select the matching role, then sign in with one of these seeded demo
          accounts.
        </p>
        <ul className="demo-account-list">
          {DEMO_ACCOUNTS.map((account) => (
            <li key={account.email}>
              <span className="demo-account-role">{account.role}</span>
              <span className="demo-account-identity">{account.name}</span>
              <span className="demo-account-creds">
                <code>{account.email}</code>
                <span aria-hidden="true"> / </span>
                <span className="visually-hidden"> password </span>
                <code>{account.password}</code>
              </span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
