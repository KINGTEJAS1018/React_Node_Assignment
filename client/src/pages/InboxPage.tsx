import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGetInboxQuery } from '../features/requests/requestsApi';
import { usePagination } from '../hooks/usePagination';
import { useDebounce } from '../hooks/useDebounce';
import { Pagination } from '../components/molecules/Pagination';
import { StatusBadge } from '../components/molecules/StatusBadge';
import { Button } from '../components/atoms/Button';
import { Spinner } from '../components/atoms/Spinner';

export const InboxPage: React.FC = () => {
  const { page, limit, setPage, resetPage } = usePagination(1, 10);
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { data, isLoading } = useGetInboxQuery({
    page,
    limit,
    type: typeFilter || undefined,
    search: debouncedSearch || undefined,
  });

  if (isLoading) return <Spinner label="Loading approval inbox..." />;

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
          <div className="pagination-controls">
            <input
              type="search"
              className="form-input"
              placeholder="Search reason or category..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                resetPage();
              }}
            />
            <select
              aria-label="Filter inbox by type"
              className="form-input"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                resetPage();
              }}
            >
              <option value="">All Types</option>
              <option value="Leave">Leave</option>
              <option value="Work From Home">Work From Home</option>
              <option value="Expense Claim">Expense Claim</option>
            </select>
          </div>
        </div>

        {items.length === 0 ? (
          <p className="page-meta">All caught up — no pending requests in your inbox.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>ID & Type</th>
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
                      <strong>#{req.requestNumber}</strong> {req.type}
                    </td>
                    <td>{req.ownerName || 'Employee'}</td>
                    <td>
                      {req.type === 'Expense Claim'
                        ? `${req.category} — ₹${req.amount}`
                        : `${req.days} day(s) — ${req.reason}`}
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
