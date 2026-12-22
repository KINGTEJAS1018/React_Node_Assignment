import { baseApi } from '../../services/baseApi';
import { ApiSuccessResponse } from '../../types/api.types';

export interface HealthData {
  status: 'UP' | 'DOWN';
  server: 'UP' | 'DOWN';
  database: 'UP' | 'DOWN';
  timestamp: string;
}

export const healthApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getHealth: builder.query<HealthData, void>({
      query: () => '/health',
      transformResponse: (res: ApiSuccessResponse<HealthData>) => res.data,
      providesTags: ['Health'],
    }),
  }),
});

export const { useGetHealthQuery } = healthApi;
