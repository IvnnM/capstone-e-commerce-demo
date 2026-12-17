import type { ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  homeForRole,
  isRole,
  ROLE_LABELS,
  ROLE_OPTIONS,
} from '../auth/roles';

interface RoleSwitchProps {
  className?: string;
}

/**
 * In-app role switch shown on signed-in screens. Switching updates the
 * active role without re-login, persists it, and transfers to the matching
 * role's home screen.
 */
export function RoleSwitch({ className }: RoleSwitchProps) {
  const { role, switchRole } = useAuth();
  const navigate = useNavigate();

  if (!role) return null;

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    if (!isRole(next) || next === role) return;
    switchRole(next);
    navigate(homeForRole(next), { replace: true });
  };

  return (
    <label
      className={`role-switch-field${className ? ` ${className}` : ''}`}
      htmlFor="active-role"
    >
      <span className="role-switch-label" aria-hidden="true">
        Active role
      </span>
      <select
        id="active-role"
        className="role-switch-select"
        aria-label="Active role"
        data-testid="role-switch"
        value={role}
        onChange={handleChange}
      >
        {ROLE_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {ROLE_LABELS[option]}
          </option>
        ))}
      </select>
    </label>
  );
}
