import React from 'react';
import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { RootState } from '../../app/store';
import { getToken } from '../../utils/tokenHelper';
import { Spinner } from '../atoms/Spinner';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { isAuthenticated, isRestoring } = useSelector(
    (state: RootState) => state.auth
  );
  const hasToken = Boolean(getToken());

  if (isRestoring || (hasToken && !isAuthenticated)) {
    return <Spinner label="Restoring session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};
