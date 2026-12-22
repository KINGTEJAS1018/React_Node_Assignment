import React from 'react';
import {
  useCreateDelegationMutation,
  useListDelegateCandidatesQuery,
  useListMyDelegationsQuery,
  useRevokeDelegationMutation,
} from '../features/delegations/delegationsApi';
import { useAuth } from '../hooks/useAuth';
import { usePagination } from '../hooks/usePagination';
import { useAppDispatch } from '../app/hooks';
import { showToast } from '../features/ui/uiSlice';
import { DelegationForm } from '../components/organisms/DelegationForm';
import { DelegationList } from '../components/organisms/DelegationList';
import { Pagination } from '../components/molecules/Pagination';
import { SkeletonLoader } from '../components/atoms/SkeletonLoader';
import { ErrorState } from '../components/molecules/ErrorState';

export const DelegationsPage: React.FC = () => {
  const { user } = useAuth();
  const { page, limit, setPage } = usePagination(1, 10);
  const { data: delegationsData, isLoading, isError, refetch } = useListMyDelegationsQuery({ page, limit });
  const { data: candidates } = useListDelegateCandidatesQuery();
  const [createDelegation, { isLoading: isCreating }] = useCreateDelegationMutation();
  const [revokeDelegation] = useRevokeDelegationMutation();
  const dispatch = useAppDispatch();

  async function handleCreate(payload: {
    delegateId: string;
    startDate: string;
    endDate: string;
  }) {
    try {
      await createDelegation(payload).unwrap();
      dispatch(showToast({ type: 'success', message: 'Delegation created' }));
    } catch {
      // Handled globally
    }
  }

  async function handleRevoke(id: string) {
    try {
      await revokeDelegation(id).unwrap();
      dispatch(showToast({ type: 'success', message: 'Delegation revoked' }));
    } catch {
      // Handled globally
    }
  }

  if (isLoading) return <SkeletonLoader rows={4} />;
  if (isError) return <ErrorState message="Failed to load delegations." onRetry={refetch} />;

  return (
    <section className="stack">
      <div className="page-header">
        <div>
          <div className="breadcrumb">ApproveIt / Delegations</div>
          <h1 className="page-title">Approval Delegations</h1>
          <p className="page-meta">
            Hand over your approval authority to another user for a date range.
          </p>
        </div>
      </div>

      {user && ['Manager', 'HR'].includes(user.role) && (
        <DelegationForm
          candidates={candidates || []}
          isSubmitting={isCreating}
          onSubmit={handleCreate}
        />
      )}

      <DelegationList
        items={delegationsData?.items || []}
        currentUserId={user?.id || ''}
        onRevoke={handleRevoke}
      />

      {delegationsData?.pagination && (
        <Pagination
          pagination={delegationsData.pagination}
          onPageChange={setPage}
        />
      )}
    </section>
  );
};
