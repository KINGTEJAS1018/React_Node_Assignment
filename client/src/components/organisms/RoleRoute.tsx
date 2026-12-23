import React from 'react';
import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { RootState } from '../../app/store';
import { UserRole } from '../../types/auth.types';
import { getToken } from '../../utils/tokenHelper';
import { Spinner } from '../atoms/Spinner';

interface RoleRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const RoleRoute: React.FC<RoleRouteProps> = ({
  allowedRoles,
  children,
}) => {
  const { user, isAuthenticated, isRestoring } = useSelector(
    (state: RootState) => state.auth
  );
  const hasToken = Boolean(getToken());

  if (isRestoring || (hasToken && !isAuthenticated)) {
    return <Spinner label="Checking permissions..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
};
