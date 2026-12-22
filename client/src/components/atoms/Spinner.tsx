import React from 'react';

export const Spinner: React.FC<{ label?: string }> = ({ label = 'Loading...' }) => {
  return <div role="status">{label}</div>;
};
