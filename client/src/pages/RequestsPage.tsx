import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  useCreateRequestMutation,
  useGetLeaveBalanceQuery,
  useGetMyRequestsQuery,
  useGetRequestByIdQuery,
  useWithdrawRequestMutation,
} from '../features/requests/requestsApi';
import {
  useCreateManagerRequestMutation,
  useGetMyManagerRequestsQuery,
  useListManagersQuery,
} from '../features/users/usersApi';
import { useAuth } from '../hooks/useAuth';
import { usePagination } from '../hooks/usePagination';
import { useFilters } from '../hooks/useFilters';
import { useAppDispatch } from '../app/hooks';
import { showToast } from '../features/ui/uiSlice';
import { CreateRequestPayload } from '../types/request.types';
import { LeaveBalanceCard } from '../components/molecules/LeaveBalanceCard';
import { Pagination } from '../components/molecules/Pagination';
import { FilterBar } from '../components/molecules/FilterBar';
import { StatusBadge } from '../components/molecules/StatusBadge';
import { SkeletonLoader } from '../components/atoms/SkeletonLoader';
import { EmptyState } from '../components/molecules/EmptyState';
import { ErrorState } from '../components/molecules/ErrorState';
import { RequestForm } from '../components/organisms/RequestForm';
import { ManagerRequestForm } from '../components/organisms/ManagerRequestForm';
import { RequestTypeIcon } from '../components/atoms/RequestTypeIcon';
import { Button } from '../components/atoms/Button';

const INITIAL_FILTERS = { status: '', type: '' };

export const RequestsPage: React.FC = () => {
  const { user } = useAuth();
  const { page, limit, setPage, resetPage } = usePagination(1, 5);
  const { search, debouncedSearch, setSearch, filters, updateFilter, resetFilters } =
    useFilters(INITIAL_FILTERS);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const managerSectionRef = useRef<HTMLDivElement | null>(null);

  const dispatch = useAppDispatch();

  const { data: requestsData, isLoading, isError, refetch } = useGetMyRequestsQuery({
    page,
    limit,
    status: filters.status || undefined,
    type: filters.type || undefined,
    search: debouncedSearch || undefined,
    sortBy: 'createdAt',
    sortOrder,
  });
  const { data: balanceData } = useGetLeaveBalanceQuery();
  const { data: detailData } = useGetRequestByIdQuery(selectedId!, {
    skip: !selectedId,
  });
  const { data: managers } = useListManagersQuery();
  const { data: myMgrReqs } = useGetMyManagerRequestsQuery({ page: 1, limit: 5 });

  const [createRequest, { isLoading: isCreating }] = useCreateRequestMutation();
  const [withdrawRequest] = useWithdrawRequestMutation();
  const [createManagerRequest, { isLoading: isMgrSubmitting }] =
    useCreateManagerRequestMutation();

  async function handleCreateRequest(payload: CreateRequestPayload) {
    try {
      const created = await createRequest(payload).unwrap();
      setSelectedId(created.id);
      dispatch(
        showToast({ type: 'success', message: `Request #${created.requestNumber} raised` })
      );
    } catch {
      // Handled globally
    }
  }

  async function handleWithdraw(id: string) {
    try {
      await withdrawRequest(id).unwrap();
      dispatch(showToast({ type: 'success', message: 'Request withdrawn' }));
    } catch {
      // Handled globally
    }
  }

  async function handleCreateManagerReq(payload: {
    requestedManagerId: string;
    reason: string;
  }) {
    try {
      await createManagerRequest(payload).unwrap();
      dispatch(
        showToast({ type: 'success', message: 'Manager change request submitted' })
      );
    } catch {
      // Handled globally
    }
  }

  if (isLoading) return <SkeletonLoader rows={5} />;
  if (isError) return <ErrorState message="Failed to load requests." onRetry={refetch} />;

  const items = requestsData?.items || [];
  const hasPendingManagerReq = (myMgrReqs?.items || []).some(
    (r) => r.status === 'Pending'
  );

  return (
    <section className="stack">
      <div className="page-header">
        <div>
          <div className="breadcrumb">ApproveIt / My Requests</div>
          <h1 className="page-title">My Requests</h1>
          <p className="page-meta">
            Raise Leave, Work From Home, or Expense Claim requests and track approvals.
          </p>
        </div>
      </div>

      <div className="grid-2">
        {balanceData && <LeaveBalanceCard balance={balanceData} />}
        <RequestForm
          hasManager={Boolean(user?.managerId)}
          isSubmitting={isCreating}
          onSubmit={handleCreateRequest}
          onRequestManagerClick={() =>
            managerSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
          }
        />
      </div>

      <div className="split-layout">
        <div className="card">
          <div className="toolbar">
            <h2>Request History</h2>
            <div className="pagination-controls">
              <FilterBar
                search={search}
                onSearchChange={(val) => {
                  setSearch(val);
                  resetPage();
                }}
                selects={[
                  {
                    key: 'status',
                    label: 'Filter by status',
                    value: filters.status,
                    options: [
                      { label: 'All Statuses', value: '' },
                      { label: 'Pending', value: 'Pending' },
                      { label: 'Approved', value: 'Approved' },
                      { label: 'Sent Back', value: 'Sent Back' },
                      { label: 'Rejected', value: 'Rejected' },
                      { label: 'Withdrawn', value: 'Withdrawn' },
                    ],
                    onChange: (val) => {
                      updateFilter('status', val);
                      resetPage();
                    },
                  },
                  {
                    key: 'type',
                    label: 'Filter by type',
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
                  resetPage();
                }}
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))
                }
              >
                Sort: {sortOrder === 'desc' ? 'Newest' : 'Oldest'}
              </Button>
            </div>
          </div>

          {items.length === 0 ? (
            <EmptyState
              title="No requests found"
              message="Raise your first request above or clear filters."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>ID &amp; Type</th>
                    <th>Details</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((req) => (
                    <tr key={req.id}>
                      <td>
                        <RequestTypeIcon type={req.type} />
                        <strong>#{req.requestNumber}</strong> {req.type}
                      </td>
                      <td>
                        {req.type === 'Expense Claim'
                          ? `${req.category} — ₹${req.amount}`
                          : `${req.days} day(s) — ${req.reason}`}
                      </td>
                      <td>
                        <StatusBadge status={req.status} />
                      </td>
                      <td className="pagination-controls">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => setSelectedId(req.id)}
                        >
                          View
                        </Button>
                        <Link to={`/requests/${req.id}`}>
                          <Button type="button" variant="secondary">
                            Details
                          </Button>
                        </Link>
                        {req.status === 'Pending' && (
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => handleWithdraw(req.id)}
                          >
                            Withdraw
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {requestsData?.pagination && (
            <Pagination
              pagination={requestsData.pagination}
              onPageChange={setPage}
            />
          )}
        </div>

        <div className="card">
          <h2>Request Details</h2>
          {!detailData ? (
            <EmptyState
              title="No request selected"
              message="Select a request to view its approval path and audit trail."
            />
          ) : (
            <div className="stack">
              <div>
                <strong>
                  #{detailData.request.requestNumber} • {detailData.request.type}
                </strong>
                <div className="page-meta">{detailData.request.reason}</div>
              </div>
              <div>
                <strong>Approval Steps</strong>
                {detailData.request.steps.map((s) => (
                  <div key={s.order} className="page-meta">
                    Step {s.order}:{' '}
                    {s.approverName || s.approverRole || 'Reporting Manager'} —{' '}
                    {s.status}
                  </div>
                ))}
              </div>
              <div>
                <strong>Audit Trail</strong>
                {detailData.auditTrail.map((a) => (
                  <div key={a.id} className="page-meta">
                    {a.action} by {a.actorName}
                    {a.comment ? ` — "${a.comment}"` : ''}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div ref={managerSectionRef}>
        <ManagerRequestForm
          managers={managers || []}
          hasPendingRequest={hasPendingManagerReq}
          isSubmitting={isMgrSubmitting}
          onSubmit={handleCreateManagerReq}
        />
      </div>
    </section>
  );
};
