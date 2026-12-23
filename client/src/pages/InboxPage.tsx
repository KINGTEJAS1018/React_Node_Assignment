import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGetInboxQuery } from '../features/requests/requestsApi';
import { usePagination } from '../hooks/usePagination';
import { useFilters } from '../hooks/useFilters';
import { Pagination } from '../components/molecules/Pagination';
import { FilterBar } from '../components/molecules/FilterBar';
import { TypeChip } from '../components/molecules/TypeChip';
import { StatusBadge } from '../components/molecules/StatusBadge';
import { SkeletonLoader } from '../components/atoms/SkeletonLoader';
import { EmptyState } from '../components/molecules/EmptyState';
import { ErrorState } from '../components/molecules/ErrorState';
import { Button } from '../components/atoms/Button';

const INITIAL_FILTERS = { type: '' };

export const InboxPage: React.FC = () => {
  const { page, limit, setPage, resetPage } = usePagination(1, 10);
  const { search, debouncedSearch, setSearch, filters, updateFilter, resetFilters } =
    useFilters(INITIAL_FILTERS);
  const [sortBy, setSortBy] = useState<'createdAt' | 'requestNumber' | 'type'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const { data, isLoading, isError, refetch } = useGetInboxQuery({
    page,
    limit,
    type: filters.type || undefined,
    search: debouncedSearch || undefined,
    sortBy,
    sortOrder,
  });

  if (isLoading) return <SkeletonLoader rows={5} />;
  if (isError) return <ErrorState message="Failed to load inbox." onRetry={refetch} />;

  const items = data?.items || [];

  return (
    <section className="stack">
      <div className="page-header">
        <div>
          <div className="breadcrumb">ApproveIt / Inbox</div>
          <h1 className="page-title">Approval Inbox</h1>
          <p className="page-meta">
            Pending requests awaiting your approval (including delegated items).
          </p>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <h2>Pending Items ({data?.pagination?.total || 0})</h2>
          <FilterBar
            search={search}
            onSearchChange={(val) => {
              setSearch(val);
              resetPage();
            }}
            searchPlaceholder="Search reason or category..."
            sort={{
              sortBy,
              sortOrder,
              options: [
                { label: 'Created date', sortBy: 'createdAt' },
                { label: 'Request number', sortBy: 'requestNumber' },
                { label: 'Type', sortBy: 'type' },
              ],
              onChange: (field, order) => {
                setSortBy(field as typeof sortBy);
                setSortOrder(order);
                resetPage();
              },
            }}
            selects={[
              {
                key: 'type',
                label: 'Filter inbox by type',
                value: filters.type,
                options: [
                  { label: 'All Types', value: '' },
                  { label: 'Leave', value: 'Leave' },
                  { label: 'Work From Home', value: 'Work From Home' },
                  { label: 'Expense Claim', value: 'Expense Claim' },
                ],
                onChange: (val) => {
                  updateFilter('type', val);
                  resetPage();
                },
              },
            ]}
            onReset={() => {
              resetFilters();
              setSortBy('createdAt');
              setSortOrder('desc');
              resetPage();
            }}
          />
        </div>

        {items.length === 0 ? (
          <EmptyState
            title="All caught up"
            message="No pending requests in your inbox."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>ID &amp; Type</th>
                  <th>Employee</th>
                  <th>Details</th>
                  <th>Step</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((req) => (
                  <tr key={req.id}>
                    <td>
                      <strong>#{req.requestNumber}</strong> <TypeChip type={req.type} />
                    </td>
                    <td>{req.ownerName || 'Employee'}</td>
                    <td>
                      {req.type === 'Expense Claim'
                        ? `${req.category} — ₹${req.amount}`
                        : `${req.days == null ? '—' : `${req.days} day(s)`} — ${req.reason}`}
                    </td>
                    <td>
                      Step {req.currentStepIndex + 1} of {req.steps.length}
                    </td>
                    <td>
                      <StatusBadge status={req.status} />
                    </td>
                    <td>
                      <Link to={`/requests/${req.id}`}>
                        <Button type="button" variant="secondary">
                          Review
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data?.pagination && (
          <Pagination pagination={data.pagination} onPageChange={setPage} />
        )}
      </div>
    </section>
  );
};
