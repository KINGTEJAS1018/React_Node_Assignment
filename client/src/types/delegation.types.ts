import { UserRole } from './auth.types';

export interface DelegationItem {
  id: string;
  delegatorId: string;
  delegatorName: string | null;
  delegateId: string;
  delegateName: string | null;
  delegateEmail: string | null;
  startDate: string;
  endDate: string;
  isActive: boolean;
  createdAt: string;
}

export interface DelegateCandidate {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}
