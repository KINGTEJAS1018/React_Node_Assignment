import React from 'react';
import { RequestStatus } from '../../types/request.types';
import { Badge } from '../atoms/Badge';

const STATUS_VARIANT: Record<
  RequestStatus,
  'warning' | 'success' | 'danger' | 'purple' | 'info'
> = {
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'danger',
  'Sent Back': 'purple',
  Withdrawn: 'info',
  Cancelled: 'info',
};

export const StatusBadge: React.FC<{ status: RequestStatus }> = ({ status }) => {
  return <Badge variant={STATUS_VARIANT[status]} dot>{status}</Badge>;
};
