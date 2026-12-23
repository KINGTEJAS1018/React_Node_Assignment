import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  useListAllRequestsQuery,
  useListAuditEntriesQuery,
} from '../features/audit/auditApi';
import { usePagination } from '../hooks/usePagination';
import { useFilters } from '../hooks/useFilters';
import { useListUsersQuery } from '../features/users/usersApi';
import { Pagination } from '../components/molecules/Pagination';
import { FilterBar } from '../components/molecules/FilterBar';
import { StatusBadge } from '../components/molecules/StatusBadge';
import { SkeletonLoader } from '../components/atoms/SkeletonLoader';
import { EmptyState } from '../components/molecules/EmptyState';
import { ErrorState } from '../components/molecules/ErrorState';

const REQ_FILTERS = { type: '', status: '', startDate: '', endDate: '', employeeId: '' };
const AUDIT_FILTERS = { action: '' };

export const AuditExplorerPage: React.FC = () => {
  const reqPag = usePagination(1, 10);
  const auditPag = usePagination(1, 10);

  const reqFilters = useFilters(REQ_FILTERS);
  const auditFilters = useFilters(AUDIT_FILTERS);
  const [reqSortBy, setReqSortBy] = useState<'createdAt' | 'requestNumber' | 'status' | 'type'>('createdAt');
  const [reqSortOrder, setReqSortOrder] = useState<'asc' | 'desc'>('desc');
  const [auditSortBy, setAuditSortBy] = useState<'createdAt' | 'action'>('createdAt');
  const [auditSortOrder, setAuditSortOrder] = useState<'asc' | 'desc'>('desc');

  const { data: employeesData } = useListUsersQuery({
    page: 1,
    limit: 100,
    role: 'Employee',
    sortBy: 'name',
    sortOrder: 'asc',
  });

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
    employeeId: reqFilters.filters.employeeId || undefined,
    search: reqFilters.debouncedSearch || undefined,
    sortBy: reqSortBy,
    sortOrder: reqSortOrder,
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
    search: auditFilters.debouncedSearch || undefined,
    sortBy: auditSortBy,
    sortOrder: auditSortOrder,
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
            sort={{
              sortBy: reqSortBy,
              sortOrder: reqSortOrder,
              options: [
                { label: 'Created date', sortBy: 'createdAt' },
                { label: 'Request number', sortBy: 'requestNumber' },
                { label: 'Status', sortBy: 'status' },
                { label: 'Type', sortBy: 'type' },
              ],
              onChange: (field, order) => {
                setReqSortBy(field as typeof reqSortBy);
                setReqSortOrder(order);
                reqPag.resetPage();
              },
            }}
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
              {
                key: 'employeeId',
                label: 'Filter all requests by employee',
                value: reqFilters.filters.employeeId || '',
                options: [
                  { label: 'All Employees', value: '' },
                  ...(employeesData?.items || []).map((employee) => ({
                    label: employee.name,
                    value: employee.id,
                  })),
                ],
                onChange: (value) => {
                  reqFilters.updateFilter('employeeId', value);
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
              setReqSortBy('createdAt');
              setReqSortOrder('desc');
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
                        : `${r.days == null ? '—' : `${r.days} day(s)`} — ${r.reason}`}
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
            onSearchChange={(value) => {
              auditFilters.setSearch(value);
              auditPag.resetPage();
            }}
            searchPlaceholder="Search audit comments..."
            sort={{
              sortBy: auditSortBy,
              sortOrder: auditSortOrder,
              options: [
                { label: 'Created date', sortBy: 'createdAt' },
                { label: 'Action', sortBy: 'action' },
              ],
              onChange: (field, order) => {
                setAuditSortBy(field as typeof auditSortBy);
                setAuditSortOrder(order);
                auditPag.resetPage();
              },
            }}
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
              setAuditSortBy('createdAt');
              setAuditSortOrder('desc');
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
