import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  accent?: 'amber' | 'green' | 'purple';
}

export const StatCard: React.FC<StatCardProps> = ({ label, value, subtitle, accent }) => {
  return (
    <div className={`card stat-card${accent ? ` stat-card-${accent}` : ''}`}>
      <div className="page-meta">{label}</div>
      <div className="kpi-value">{value}</div>
      {subtitle && <div className="page-meta">{subtitle}</div>}
    </div>
  );
};
