import { baseApi } from '../../services/baseApi';
import { ApiSuccessResponse } from '../../types/api.types';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  entityType: string | null;
  entityId: string | null;
  createdAt: string;
}

export const notificationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listNotifications: builder.query<
      { items: NotificationItem[]; unreadCount: number },
      void
    >({
      query: () => '/notifications',
      transformResponse: (
        res: ApiSuccessResponse<{ items: NotificationItem[]; unreadCount: number }>
      ) => res.data,
      providesTags: ['Notifications'],
    }),
    markNotificationRead: builder.mutation<NotificationItem, string>({
      query: (id) => ({ url: `/notifications/${id}/read`, method: 'PATCH' }),
      transformResponse: (res: ApiSuccessResponse<NotificationItem>) => res.data,
      invalidatesTags: ['Notifications'],
    }),
    markAllNotificationsRead: builder.mutation<{ message: string }, void>({
      query: () => ({ url: '/notifications/read-all', method: 'POST' }),
      transformResponse: (res: ApiSuccessResponse<{ message: string }>) => res.data,
      invalidatesTags: ['Notifications'],
    }),
  }),
});

export const {
  useListNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} = notificationsApi;
