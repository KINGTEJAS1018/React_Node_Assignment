import React, { useState } from 'react';
import {
  useDecideManagerRequestMutation,
  useListManagerRequestsQuery,
  useListUsersQuery,
  useUpdateUserMutation,
} from '../features/users/usersApi';
import { usePagination } from '../hooks/usePagination';
import { useFilters } from '../hooks/useFilters';
import { useAppDispatch } from '../app/hooks';
import { showToast } from '../features/ui/uiSlice';
import { AdminUser } from '../types/user.types';
import { UserRole } from '../types/auth.types';
import { UserEditForm } from '../components/organisms/UserEditForm';
import { Pagination } from '../components/molecules/Pagination';
import { FilterBar } from '../components/molecules/FilterBar';
import { SkeletonLoader } from '../components/atoms/SkeletonLoader';
import { EmptyState } from '../components/molecules/EmptyState';
import { ErrorState } from '../components/molecules/ErrorState';
import { Badge } from '../components/atoms/Badge';
import { Button } from '../components/atoms/Button';

const INITIAL_FILTERS = {};

export const UsersPage: React.FC = () => {
  const { page, limit, setPage, resetPage } = usePagination(1, 10);
  const { search, debouncedSearch, setSearch, resetFilters } =
    useFilters(INITIAL_FILTERS);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [rejectComments, setRejectComments] = useState<Record<string, string>>({});

  const { data: usersData, isLoading, isError, refetch } = useListUsersQuery({
    page,
    limit,
    search: debouncedSearch || undefined,
  });
  const { data: mgrReqData } = useListManagerRequestsQuery({
    page: 1,
    limit: 20,
    status: 'Pending',
  });
  const [updateUser, { isLoading: isUpdating }] = useUpdateUserMutation();
  const [decideManagerRequest] = useDecideManagerRequestMutation();
  const dispatch = useAppDispatch();

  async function handleSaveUser(patch: {
    id: string;
    role: UserRole;
    managerId: string | null;
    leaveBalance: number;
  }) {
    try {
      await updateUser(patch).unwrap();
      setEditingUser(null);
      dispatch(showToast({ type: 'success', message: 'User updated successfully' }));
    } catch {
      // Handled globally
    }
  }

  async function handleDecide(id: string, decision: 'Approved' | 'Rejected') {
    const comment = rejectComments[id]?.trim();
    if (decision === 'Rejected' && !comment) {
      dispatch(
        showToast({ type: 'error', message: 'Comment is required to reject' })
      );
      return;
    }
    try {
      await decideManagerRequest({ id, decision, comment }).unwrap();
      dispatch(
        showToast({ type: 'success', message: `Manager request ${decision.toLowerCase()}` })
      );
    } catch {
      // Handled globally
    }
  }

  if (isLoading) return <SkeletonLoader rows={5} />;
  if (isError) return <ErrorState message="Failed to load users." onRetry={refetch} />;

  const users = usersData?.items || [];
  const pendingManagerReqs = mgrReqData?.items || [];

  return (
    <section className="stack">
      <div className="page-header">
        <div>
          <div className="breadcrumb">ApproveIt / Admin / Users</div>
          <h1 className="page-title">Users, Roles &amp; Reporting Lines</h1>
          <p className="page-meta">
            Assign roles, reporting managers, leave balances, and review manager requests.
          </p>
        </div>
      </div>

      {editingUser && (
        <UserEditForm
          user={editingUser}
          allUsers={users}
          isSaving={isUpdating}
          onSave={handleSaveUser}
          onCancel={() => setEditingUser(null)}
        />
      )}

      <div className="card">
        <div className="toolbar">
          <h2>Users</h2>
          <FilterBar
            search={search}
            onSearchChange={(val) => {
              setSearch(val);
              resetPage();
            }}
            searchPlaceholder="Search name or email..."
            onReset={() => {
              resetFilters();
              resetPage();
            }}
          />
        </div>

        {users.length === 0 ? (
          <EmptyState title="No users found" message="Try adjusting your search query." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Reporting Manager</th>
                  <th>Leave Balance</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.email}</td>
                    <td>
                      <Badge variant="info">{u.role}</Badge>
                    </td>
                    <td>{u.managerName || 'None'}</td>
                    <td>{u.leaveBalance} days</td>
                    <td>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setEditingUser(u)}
                      >
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {usersData?.pagination && (
          <Pagination pagination={usersData.pagination} onPageChange={setPage} />
        )}
      </div>

      <div className="card">
        <h2>Pending Manager Change Requests ({pendingManagerReqs.length})</h2>
        {pendingManagerReqs.length === 0 ? (
          <EmptyState
            title="No pending requests"
            message="All manager-change requests have been reviewed."
          />
        ) : (
          <div className="stack">
            {pendingManagerReqs.map((mr) => (
              <div key={mr.id} className="step-row">
                <div className="toolbar">
                  <div>
                    <strong>{mr.employeeName}</strong> →{' '}
                    <strong>{mr.requestedManagerName}</strong>
                    <div className="page-meta">Reason: {mr.reason}</div>
                  </div>
                  <div className="pagination-controls">
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Comment (required to reject)"
                      value={rejectComments[mr.id] || ''}
                      onChange={(e) =>
                        setRejectComments((prev) => ({
                          ...prev,
                          [mr.id]: e.target.value,
                        }))
                      }
                    />
                    <Button
                      type="button"
                      onClick={() => handleDecide(mr.id, 'Approved')}
                    >
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => handleDecide(mr.id, 'Rejected')}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
