import React from 'react';
import { useGetHealthQuery } from '../features/health/healthApi';
import { Badge } from '../components/atoms/Badge';
import { Spinner } from '../components/atoms/Spinner';

export const HealthPage: React.FC = () => {
  const { data, isLoading, isError } = useGetHealthQuery();

  if (isLoading) return <Spinner label="Checking system health..." />;

  const overallStatus = isError || !data ? 'DOWN' : data.status;

  return (
    <section className="card">
      <h1>System Health</h1>
      <p>
        Overall Status:{' '}
        <Badge variant={overallStatus === 'UP' ? 'success' : 'danger'}>
          {overallStatus}
        </Badge>
      </p>
      {data && (
        <div>
          <p>
            Server:{' '}
            <Badge variant={data.server === 'UP' ? 'success' : 'danger'}>
              {data.server}
            </Badge>
          </p>
          <p>
            Database:{' '}
            <Badge variant={data.database === 'UP' ? 'success' : 'danger'}>
              {data.database}
            </Badge>
          </p>
        </div>
      )}
    </section>
  );
};
