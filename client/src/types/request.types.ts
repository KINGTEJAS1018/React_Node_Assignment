import { RequestType, ApproverType } from './workflow.types';

export type RequestStatus =
  | 'Pending'
  | 'Sent Back'
  | 'Approved'
  | 'Rejected'
  | 'Withdrawn'
  | 'Cancelled';

export type LeaveType = 'Casual' | 'Annual' | 'Sick';

export interface RequestStep {
  order: number;
  approverType: ApproverType;
  approverRole: string | null;
  approverId: string | null;
  approverName: string | null;
  escalationTimeoutMinutes: number;
  status: string;
  actedAt: string | null;
  comment: string | null;
  escalated?: boolean;
}

export interface RequestItem {
  id: string;
  requestNumber: number;
  version: number;
  ownerId: string;
  ownerName: string | null;
  type: RequestType;
  status: RequestStatus;
  leaveType: LeaveType | null;
  startDate: string | null;
  endDate: string | null;
  days: number | null;
  expenseDate: string | null;
  category: string | null;
  amount: number | null;
  reason: string;
  currentStepIndex: number;
  stepStartedAt: string;
  steps: RequestStep[];
  createdAt: string;
  updatedAt: string;
}

export interface AuditEntryItem {
  id: string;
  action: string;
  actorName: string;
  actorRole: string | null;
  onBehalfOfName?: string | null;
  comment: string | null;
  createdAt: string;
}

export interface RequestPermissions {
  canApprove: boolean;
  canReject: boolean;
  canSendBack: boolean;
  canWithdraw: boolean;
  canResubmit: boolean;
  canCancel: boolean;
}

export interface RequestDetailResponse {
  request: RequestItem;
  auditTrail: AuditEntryItem[];
  permissions: RequestPermissions;
}

export interface LeaveBalanceSummary {
  total: number;
  pending: number;
  available: number;
}

export interface CreateRequestPayload {
  type: RequestType;
  leaveType?: LeaveType;
  startDate?: string;
  endDate?: string;
  expenseDate?: string;
  category?: string;
  amount?: number;
  reason: string;
}
