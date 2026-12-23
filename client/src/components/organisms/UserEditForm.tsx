import React, { useState } from 'react';
import { UserRole } from '../../types/auth.types';
import { AdminUser, ManagerOption } from '../../types/user.types';
import { Button } from '../atoms/Button';

interface UserEditFormProps {
  user: AdminUser;
  allUsers: Array<AdminUser | ManagerOption>;
  isSaving: boolean;
  managersLoading?: boolean;
  managersError?: boolean;
  onRetryManagers?: () => void;
  onSave: (patch: {
    id: string;
    role: UserRole;
    managerId: string | null;
    leaveBalance: number;
  }) => void;
  onCancel: () => void;
}

export const UserEditForm: React.FC<UserEditFormProps> = ({
  user,
  allUsers,
  isSaving,
  managersLoading = false,
  managersError = false,
  onRetryManagers,
  onSave,
  onCancel,
}) => {
  const [role, setRole] = useState<UserRole>(user.role);
  const [managerId, setManagerId] = useState<string>(user.managerId || '');
  const [leaveBalance, setLeaveBalance] = useState<number>(user.leaveBalance);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSave({
      id: user.id,
      role,
      managerId: managerId || null,
      leaveBalance,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="card">
      <h3>Edit User: {user.name}</h3>
      <div className="grid-3">
        <div className="form-field">
          <label className="form-label" htmlFor="edit-role">
            Role
          </label>
          <select
            id="edit-role"
            className="form-input"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
          >
            <option value="Employee">Employee</option>
            <option value="Manager">Manager</option>
            <option value="HR">HR</option>
            <option value="Admin">Admin</option>
          </select>
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="edit-manager">
            Reporting Manager
          </label>
          <select
            id="edit-manager"
            className="form-input"
            value={managerId}
            disabled={managersLoading || managersError}
            onChange={(e) => setManagerId(e.target.value)}
          >
            <option value="">None</option>
            {allUsers
              .filter((u) => u.id !== user.id && (!('role' in u) || u.role === 'Manager'))
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}{'role' in u ? ` (${u.role})` : ''}
                </option>
              ))}
          </select>
        </div>
        {managersLoading && <p role="status">Loading managers...</p>}
        {managersError && (
          <div role="alert">
            <span>Failed to load managers.</span>{' '}
            {onRetryManagers && (
              <Button type="button" variant="secondary" onClick={onRetryManagers}>
                Retry managers
              </Button>
            )}
          </div>
        )}

        <div className="form-field">
          <label className="form-label" htmlFor="edit-balance">
            Leave Balance (days)
          </label>
          <input
            id="edit-balance"
            type="number"
            min={0}
            className="form-input"
            value={leaveBalance}
            onChange={(e) => setLeaveBalance(Math.max(0, Number(e.target.value)))}
          />
        </div>
      </div>

      <div className="pagination-controls">
        <Button type="submit" disabled={isSaving}>
          {isSaving ? 'Saving...' : 'Save Changes'}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
};
