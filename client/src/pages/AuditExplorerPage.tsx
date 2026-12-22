import React from 'react';
import { Link } from 'react-router-dom';
import {
  useListAllRequestsQuery,
  useListAuditEntriesQuery,
} from '../features/audit/auditApi';
import { usePagination } from '../hooks/usePagination';
import { useFilters } from '../hooks/useFilters';
import { Pagination } from '../components/molecules/Pagination';
import { FilterBar } from '../components/molecules/FilterBar';
import { StatusBadge } from '../components/molecules/StatusBadge';
import { SkeletonLoader } from '../components/atoms/SkeletonLoader';
import { EmptyState } from '../components/molecules/EmptyState';
import { ErrorState } from '../components/molecules/ErrorState';

const REQ_FILTERS = { type: '', status: '', startDate: '', endDate: '' };
const AUDIT_FILTERS = { action: '' };

export const AuditExplorerPage: React.FC = () => {
  const reqPag = usePagination(1, 10);
  const auditPag = usePagination(1, 10);

  const reqFilters = useFilters(REQ_FILTERS);
  const auditFilters = useFilters(AUDIT_FILTERS);

  const {
    data: allReqs,
    isLoading: reqsLoading,
    isError: reqsError,
    refetch: refetchReqs,
  } = useListAllRequestsQuery({
    page: reqPag.page,
    limit: reqPag.limit,
    type: reqFilters.filters.type || undefined,
    status: reqFilters.filters.status || undefined,
    startDate: reqFilters.filters.startDate || undefined,
    endDate: reqFilters.filters.endDate || undefined,
    search: reqFilters.debouncedSearch || undefined,
  });

  const {
    data: auditData,
    isLoading: auditLoading,
    isError: auditError,
    refetch: refetchAudit,
  } = useListAuditEntriesQuery({
    page: auditPag.page,
    limit: auditPag.limit,
    action: auditFilters.filters.action || undefined,
  });

  if (reqsLoading || auditLoading) return <SkeletonLoader rows={6} />;
  if (reqsError || auditError) {
    return (
      <ErrorState
        message="Failed to load audit data."
        onRetry={() => {
          refetchReqs();
          refetchAudit();
        }}
      />
    );
  }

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
          <FilterBar
            search={reqFilters.search}
            onSearchChange={(val) => {
              reqFilters.setSearch(val);
              reqPag.resetPage();
            }}
            searchPlaceholder="Search reason..."
            selects={[
              {
                key: 'type',
                label: 'Filter all requests by type',
                value: reqFilters.filters.type,
                options: [
                  { label: 'All Types', value: '' },
                  { label: 'Leave', value: 'Leave' },
                  { label: 'Work From Home', value: 'Work From Home' },
                  { label: 'Expense Claim', value: 'Expense Claim' },
                ],
                onChange: (val) => {
                  reqFilters.updateFilter('type', val);
                  reqPag.resetPage();
                },
              },
              {
                key: 'status',
                label: 'Filter all requests by status',
                value: reqFilters.filters.status,
                options: [
                  { label: 'All Statuses', value: '' },
                  { label: 'Pending', value: 'Pending' },
                  { label: 'Approved', value: 'Approved' },
                  { label: 'Rejected', value: 'Rejected' },
                  { label: 'Sent Back', value: 'Sent Back' },
                  { label: 'Withdrawn', value: 'Withdrawn' },
                  { label: 'Cancelled', value: 'Cancelled' },
                ],
                onChange: (val) => {
                  reqFilters.updateFilter('status', val);
                  reqPag.resetPage();
                },
              },
            ]}
            showDateRange
            startDate={reqFilters.filters.startDate}
            endDate={reqFilters.filters.endDate}
            onStartDateChange={(val) => {
              reqFilters.updateFilter('startDate', val);
              reqPag.resetPage();
            }}
            onEndDateChange={(val) => {
              reqFilters.updateFilter('endDate', val);
              reqPag.resetPage();
            }}
            onReset={() => {
              reqFilters.resetFilters();
              reqPag.resetPage();
            }}
          />
        </div>

        {(allReqs?.items || []).length === 0 ? (
          <EmptyState
            title="No matching requests"
            message="Try adjusting your filters or date range."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>ID &amp; Type</th>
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
        )}

        {allReqs?.pagination && (
          <Pagination pagination={allReqs.pagination} onPageChange={reqPag.setPage} />
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <h2>System Audit Explorer</h2>
          <FilterBar
            search={auditFilters.search}
            onSearchChange={auditFilters.setSearch}
            searchPlaceholder="Filter visible..."
            selects={[
              {
                key: 'action',
                label: 'Filter audit by action',
                value: auditFilters.filters.action,
                options: [
                  { label: 'All Actions', value: '' },
                  { label: 'Raised', value: 'Raised' },
                  { label: 'Approved', value: 'Approved' },
                  { label: 'Rejected', value: 'Rejected' },
                  { label: 'Sent Back', value: 'Sent Back' },
                  { label: 'Resubmitted', value: 'Resubmitted' },
                  { label: 'Withdrawn', value: 'Withdrawn' },
                  { label: 'Cancelled', value: 'Cancelled' },
                  { label: 'Escalated', value: 'Escalated' },
                ],
                onChange: (val) => {
                  auditFilters.updateFilter('action', val);
                  auditPag.resetPage();
                },
              },
            ]}
            onReset={() => {
              auditFilters.resetFilters();
              auditPag.resetPage();
            }}
          />
        </div>

        {(auditData?.items || []).length === 0 ? (
          <EmptyState
            title="No audit entries"
            message="No audit actions match the selected filter."
          />
        ) : (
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
        )}

        {auditData?.pagination && (
          <Pagination pagination={auditData.pagination} onPageChange={auditPag.setPage} />
        )}
      </div>
    </section>
  );
};
