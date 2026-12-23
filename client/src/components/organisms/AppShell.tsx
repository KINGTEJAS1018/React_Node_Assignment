import React from 'react';
import { User } from '../../types/auth.types';
import { NavBar } from './NavBar';
import { BottomNav } from './BottomNav';
import { ToastContainer } from '../molecules/Toast';

interface AppShellProps {
  user: User | null;
  onLogout: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ user, onLogout, children }) => {
  return (
    <div className="app-shell">
      <NavBar user={user} onLogout={onLogout} />
      <ToastContainer />
      <main className="main-content">{children}</main>
      {user && <BottomNav role={user.role} />}
    </div>
  );
};
