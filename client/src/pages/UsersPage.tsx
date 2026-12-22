import React, { useState } from 'react';
import {
  useDecideManagerRequestMutation,
  useListManagerRequestsQuery,
  useListUsersQuery,
  useUpdateUserMutation,
} from '../features/users/usersApi';
import { usePagination } from '../hooks/usePagination';
import { useDebounce } from '../hooks/useDebounce';
import { useAppDispatch } from '../app/hooks';
import { showToast } from '../features/ui/uiSlice';
import { AdminUser } from '../types/user.types';
import { UserRole } from '../types/auth.types';
import { UserEditForm } from '../components/organisms/UserEditForm';
import { Pagination } from '../components/molecules/Pagination';
import { Badge } from '../components/atoms/Badge';
import { Button } from '../components/atoms/Button';
import { Spinner } from '../components/atoms/Spinner';

export const UsersPage: React.FC = () => {
  const { page, limit, setPage, resetPage } = usePagination(1, 10);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [rejectComments, setRejectComments] = useState<Record<string, string>>({});

  const { data: usersData, isLoading } = useListUsersQuery({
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

  if (isLoading) return <Spinner label="Loading users..." />;

  const users = usersData?.items || [];
  const pendingManagerReqs = mgrReqData?.items || [];

  return (
    <section className="stack">
      <div className="page-header">
        <div>
          <div className="breadcrumb">ApproveIt / Admin / Users</div>
          <h1 className="page-title">Users, Roles & Reporting Lines</h1>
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
          <input
            type="search"
            className="form-input"
            style={{ maxWidth: 260 }}
            placeholder="Search name or email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              resetPage();
            }}
          />
        </div>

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

        {usersData?.pagination && (
          <Pagination pagination={usersData.pagination} onPageChange={setPage} />
        )}
      </div>

      <div className="card">
        <h2>Pending Manager Change Requests ({pendingManagerReqs.length})</h2>
        {pendingManagerReqs.length === 0 ? (
          <p className="page-meta">No pending manager-change requests.</p>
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
