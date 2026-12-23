import React from 'react';

interface BadgeProps {
  variant?: 'success' | 'warning' | 'danger' | 'purple' | 'info';
  dot?: boolean;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({ variant = 'info', dot = false, children }) => {
  return <span className={`badge badge-${variant}${dot ? ' badge-dot' : ''}`}>{children}</span>;
};
