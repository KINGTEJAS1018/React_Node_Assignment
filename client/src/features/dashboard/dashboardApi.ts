import { baseApi } from '../../services/baseApi';
import { ApiSuccessResponse } from '../../types/api.types';
import { UserRole } from '../../types/auth.types';
import { LeaveBalanceSummary, RequestItem } from '../../types/request.types';

export interface DashboardData {
  role: UserRole;
  leaveBalance: LeaveBalanceSummary;
  countsByStatus?: Record<string, number>;
  totalRequests?: number;
  pendingApprovalsCount?: number;
  activeDelegationsInCount?: number;
  teamSize?: number;
  activeUsersCount?: number;
  recentRequests: RequestItem[];
}

export const dashboardApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDashboard: builder.query<DashboardData, void>({
      query: () => '/dashboard/summary',
      transformResponse: (res: ApiSuccessResponse<DashboardData>) => res.data,
      providesTags: ['Dashboard', 'Requests', 'Inbox'],
    }),
  }),
});

export const { useGetDashboardQuery } = dashboardApi;
