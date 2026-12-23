import React from 'react';
import { NavLink } from 'react-router-dom';
import { UserRole } from '../../types/auth.types';
import { ROLE_LINKS } from './navLinks';

export const BottomNav: React.FC<{ role: UserRole }> = ({ role }) => (
  <nav className="bottom-nav" aria-label="Quick navigation">
    {ROLE_LINKS[role].slice(0, 4).map((link) => (
      <NavLink key={link.to} to={link.to} end={link.to === '/'} className="bottom-nav-link">
        {link.label}
      </NavLink>
    ))}
  </nav>
);
