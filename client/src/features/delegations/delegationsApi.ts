import { baseApi } from '../../services/baseApi';
import { ApiSuccessResponse, PaginationMeta } from '../../types/api.types';
import { DelegateCandidate, DelegationItem } from '../../types/delegation.types';

export const delegationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listMyDelegations: builder.query<
      { items: DelegationItem[]; pagination: PaginationMeta },
      { page?: number; limit?: number }
    >({
      query: (params) => ({ url: '/delegations', params }),
      transformResponse: (res: ApiSuccessResponse<DelegationItem[]>) => ({
        items: res.data,
        pagination: res.pagination!,
      }),
      providesTags: ['Delegations'],
    }),
    listDelegateCandidates: builder.query<DelegateCandidate[], void>({
      query: () => '/users/delegates',
      transformResponse: (res: ApiSuccessResponse<DelegateCandidate[]>) => res.data,
      providesTags: ['Users'],
    }),
    createDelegation: builder.mutation<
      DelegationItem,
      { delegateId: string; startDate: string; endDate: string }
    >({
      query: (body) => ({ url: '/delegations', method: 'POST', body }),
      transformResponse: (res: ApiSuccessResponse<DelegationItem>) => res.data,
      invalidatesTags: ['Delegations', 'Inbox'],
    }),
    revokeDelegation: builder.mutation<DelegationItem, string>({
      query: (id) => ({ url: `/delegations/${id}/revoke`, method: 'POST' }),
      transformResponse: (res: ApiSuccessResponse<DelegationItem>) => res.data,
      invalidatesTags: ['Delegations', 'Inbox'],
    }),
  }),
});

export const {
  useListMyDelegationsQuery,
  useListDelegateCandidatesQuery,
  useCreateDelegationMutation,
  useRevokeDelegationMutation,
} = delegationsApi;
