import React from 'react';
import { NavLink } from 'react-router-dom';
import { User, UserRole } from '../../types/auth.types';
import { Badge } from '../atoms/Badge';
import { Button } from '../atoms/Button';
import { NotificationBell } from './NotificationBell';

interface NavBarProps {
  user: User | null;
  onLogout: () => void;
}

const ROLE_LINKS: Record<UserRole, Array<{ to: string; label: string }>> = {
  Employee: [
    { to: '/', label: 'Dashboard' },
    { to: '/requests', label: 'My Requests' },
  ],
  Manager: [
    { to: '/', label: 'Dashboard' },
    { to: '/inbox', label: 'Inbox' },
    { to: '/requests', label: 'My Requests' },
    { to: '/delegations', label: 'Delegations' },
    { to: '/manager', label: 'Manager' },
  ],
  HR: [
    { to: '/', label: 'Dashboard' },
    { to: '/inbox', label: 'Inbox' },
    { to: '/requests', label: 'My Requests' },
    { to: '/delegations', label: 'Delegations' },
    { to: '/audit', label: 'Audit' },
    { to: '/hr', label: 'HR' },
  ],
  Admin: [
    { to: '/', label: 'Dashboard' },
    { to: '/inbox', label: 'Inbox' },
    { to: '/requests', label: 'My Requests' },
    { to: '/workflows', label: 'Workflows' },
    { to: '/users', label: 'Users' },
    { to: '/audit', label: 'Audit' },
    { to: '/admin', label: 'Admin' },
  ],
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export const NavBar: React.FC<NavBarProps> = ({ user, onLogout }) => {
  const roleLinks = user ? ROLE_LINKS[user.role] : [];

  return (
    <header className="navbar">
      <div className="navbar-left">
        <NavLink to="/" className="navbar-brand">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect width="24" height="24" rx="6" fill="#7080F3" />
            <path
              d="M7 12.5L10.5 16L17.5 8.5"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>ApproveIt</span>
        </NavLink>
        <span className="navbar-version">Workflow Engine v1.0</span>
      </div>

      <nav className="navbar-links" aria-label="Main navigation">
        {roleLinks.map((link) => (
          <NavLink key={link.to} to={link.to} className="navbar-link">
            {link.label}
          </NavLink>
        ))}
        <NavLink to="/health" className="navbar-link">
          Health
        </NavLink>
      </nav>

      <div className="navbar-right">
        {user ? (
          <>
            <NotificationBell />
            <span className="navbar-user">
              <span className="avatar">{getInitials(user.name)}</span>
              <span>{user.name}</span>
              <Badge variant="info">{user.role}</Badge>
            </span>
            <Button type="button" variant="secondary" onClick={onLogout}>
              Logout
            </Button>
          </>
        ) : (
          <div className="navbar-links">
            <NavLink to="/login" className="navbar-link">
              Login
            </NavLink>
            <NavLink to="/register" className="navbar-link">
              Register
            </NavLink>
          </div>
        )}
      </div>
    </header>
  );
};
