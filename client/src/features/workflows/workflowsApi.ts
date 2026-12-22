import { baseApi } from '../../services/baseApi';
import { ApiSuccessResponse } from '../../types/api.types';
import { RequestType, Workflow, WorkflowStep } from '../../types/workflow.types';

export const workflowsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listWorkflows: builder.query<Workflow[], void>({
      query: () => '/workflows',
      transformResponse: (res: ApiSuccessResponse<Workflow[]>) => res.data,
      providesTags: ['Workflows'],
    }),
    upsertWorkflow: builder.mutation<
      Workflow,
      { requestType: RequestType; steps: WorkflowStep[] }
    >({
      query: ({ requestType, steps }) => ({
        url: `/workflows/${encodeURIComponent(requestType)}`,
        method: 'PUT',
        body: { steps },
      }),
      transformResponse: (res: ApiSuccessResponse<Workflow>) => res.data,
      invalidatesTags: ['Workflows'],
    }),
  }),
});

export const { useListWorkflowsQuery, useUpsertWorkflowMutation } = workflowsApi;
