import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  useListAllRequestsQuery,
  useListAuditEntriesQuery,
} from '../features/audit/auditApi';
import { usePagination } from '../hooks/usePagination';
import { useDebounce } from '../hooks/useDebounce';
import { Pagination } from '../components/molecules/Pagination';
import { StatusBadge } from '../components/molecules/StatusBadge';
import { Spinner } from '../components/atoms/Spinner';

export const AuditExplorerPage: React.FC = () => {
  const reqPag = usePagination(1, 10);
  const auditPag = usePagination(1, 10);

  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [actionFilter, setActionFilter] = useState('');

  const { data: allReqs, isLoading: reqsLoading } = useListAllRequestsQuery({
    page: reqPag.page,
    limit: reqPag.limit,
    type: typeFilter || undefined,
    status: statusFilter || undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    search: debouncedSearch || undefined,
  });

  const { data: auditData, isLoading: auditLoading } = useListAuditEntriesQuery({
    page: auditPag.page,
    limit: auditPag.limit,
    action: actionFilter || undefined,
  });

  if (reqsLoading || auditLoading) return <Spinner label="Loading audit explorer..." />;

  return (
    <section className="stack">
      <div className="page-header">
        <div>
          <div className="breadcrumb">ApproveIt / Audit &amp; All Requests</div>
          <h1 className="page-title">All Requests &amp; Audit Explorer</h1>
          <p className="page-meta">
            Organisation-wide request oversight and immutable audit trail.
          </p>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <h2>All Organisation Requests</h2>
          <div className="pagination-controls">
            <input
              type="search"
              className="form-input"
              placeholder="Search reason..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                reqPag.resetPage();
              }}
            />
            <select
              aria-label="Filter all requests by type"
              className="form-input"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                reqPag.resetPage();
              }}
            >
              <option value="">All Types</option>
              <option value="Leave">Leave</option>
              <option value="Work From Home">Work From Home</option>
              <option value="Expense Claim">Expense Claim</option>
            </select>
            <select
              aria-label="Filter all requests by status"
              className="form-input"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                reqPag.resetPage();
              }}
            >
              <option value="">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Sent Back">Sent Back</option>
              <option value="Withdrawn">Withdrawn</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <input
              type="date"
              aria-label="From date"
              className="form-input"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                reqPag.resetPage();
              }}
            />
            <input
              type="date"
              aria-label="To date"
              className="form-input"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                reqPag.resetPage();
              }}
            />
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID & Type</th>
                <th>Employee</th>
                <th>Details</th>
                <th>Status</th>
                <th>History</th>
              </tr>
            </thead>
            <tbody>
              {(allReqs?.items || []).map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>#{r.requestNumber}</strong> {r.type}
                  </td>
                  <td>{r.ownerName || 'Employee'}</td>
                  <td>
                    {r.type === 'Expense Claim'
                      ? `${r.category} — ₹${r.amount}`
                      : `${r.days ?? 1} day(s) — ${r.reason}`}
                  </td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                  <td>
                    <Link to={`/requests/${r.id}`}>View History</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {allReqs?.pagination && (
          <Pagination pagination={allReqs.pagination} onPageChange={reqPag.setPage} />
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <h2>System Audit Explorer</h2>
          <select
            aria-label="Filter audit by action"
            className="form-input"
            style={{ maxWidth: 220 }}
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              auditPag.resetPage();
            }}
          >
            <option value="">All Actions</option>
            <option value="Raised">Raised</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Sent Back">Sent Back</option>
            <option value="Resubmitted">Resubmitted</option>
            <option value="Withdrawn">Withdrawn</option>
            <option value="Cancelled">Cancelled</option>
            <option value="Escalated">Escalated</option>
          </select>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Action</th>
                <th>Actor</th>
                <th>Entity</th>
                <th>Comment</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {(auditData?.items || []).map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.action}</strong>
                  </td>
                  <td>
                    {a.actorName}
                    {a.onBehalfOfName ? ` (on behalf of ${a.onBehalfOfName})` : ''}
                  </td>
                  <td>
                    {a.entityType === 'Request' ? (
                      <Link to={`/requests/${a.entityId}`}>Open Request</Link>
                    ) : (
                      a.entityType
                    )}
                  </td>
                  <td>{a.comment || '—'}</td>
                  <td>{new Date(a.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {auditData?.pagination && (
          <Pagination pagination={auditData.pagination} onPageChange={auditPag.setPage} />
        )}
      </div>
    </section>
  );
};
