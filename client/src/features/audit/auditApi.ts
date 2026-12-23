import { baseApi } from '../../services/baseApi';
import { ApiSuccessResponse, PaginationMeta } from '../../types/api.types';
import { RequestStatus } from '../../types/request.types';
import { RequestType } from '../../types/workflow.types';

export interface AuditLogRow {
  id: string;
  entityType: 'Request' | 'ManagerChangeRequest';
  entityId: string;
  action: string;
  actorName: string;
  actorRole: string | null;
  onBehalfOfName: string | null;
  comment: string | null;
  createdAt: string;
}

export interface OrgRequestRow {
  id: string;
  requestNumber: number;
  ownerId: string;
  ownerName: string | null;
  type: RequestType;
  status: RequestStatus;
  days: number | null;
  amount: number | null;
  category: string | null;
  reason: string;
  createdAt: string;
}

export const auditApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listAuditEntries: builder.query<
      { items: AuditLogRow[]; pagination: PaginationMeta },
      {
        page?: number;
        limit?: number;
        entityType?: string;
        action?: string;
        search?: string;
        sortBy?: 'createdAt' | 'action';
        sortOrder?: 'asc' | 'desc';
      }
    >({
      query: (params) => ({ url: '/audit', params }),
      transformResponse: (res: ApiSuccessResponse<AuditLogRow[]>) => ({
        items: res.data,
        pagination: res.pagination!,
      }),
      providesTags: ['Audit'],
    }),
    listAllRequests: builder.query<
      { items: OrgRequestRow[]; pagination: PaginationMeta },
      {
        page?: number;
        limit?: number;
        status?: string;
        type?: string;
        startDate?: string;
        endDate?: string;
        search?: string;
        employeeId?: string;
        sortBy?: 'createdAt' | 'requestNumber' | 'status' | 'type';
        sortOrder?: 'asc' | 'desc';
      }
    >({
      query: (params) => ({ url: '/requests/all', params }),
      transformResponse: (res: ApiSuccessResponse<OrgRequestRow[]>) => ({
        items: res.data,
        pagination: res.pagination!,
      }),
      providesTags: ['Audit', 'Requests'],
    }),
  }),
});

export const { useListAuditEntriesQuery, useListAllRequestsQuery } = auditApi;
