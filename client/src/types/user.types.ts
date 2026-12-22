import { UserRole } from './auth.types';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  managerId: string | null;
  managerName: string | null;
  leaveBalance: number;
  isActive: boolean;
  createdAt: string;
}

export interface ManagerOption {
  id: string;
  name: string;
  email: string;
}

export interface ManagerChangeRequestItem {
  id: string;
  employeeId: string;
  employeeName: string | null;
  employeeEmail: string | null;
  requestedManagerId: string;
  requestedManagerName: string | null;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewComment: string | null;
  reviewedAt: string | null;
  createdAt: string;
}
