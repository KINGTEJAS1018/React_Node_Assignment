import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
}

export const StatCard: React.FC<StatCardProps> = ({ label, value, subtitle }) => {
  return (
    <div className="card">
      <div className="page-meta">{label}</div>
      <div className="kpi-value">{value}</div>
      {subtitle && <div className="page-meta">{subtitle}</div>}
    </div>
  );
};
