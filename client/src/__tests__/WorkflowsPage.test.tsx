import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import uiReducer from '../features/ui/uiSlice';
import { WorkflowsPage } from '../pages/WorkflowsPage';
import {
  useListWorkflowsQuery,
  useUpsertWorkflowMutation,
} from '../features/workflows/workflowsApi';

jest.mock('../features/workflows/workflowsApi', () => ({
  useListWorkflowsQuery: jest.fn(),
  useUpsertWorkflowMutation: jest.fn(),
}));

describe('WorkflowsPage & WorkflowBuilder', () => {
  it('renders workflows and saves updated steps', () => {
    const unwrap = jest.fn().mockResolvedValue({});
    const upsertFn = jest.fn().mockReturnValue({ unwrap });

    (useListWorkflowsQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: [
        {
          id: '1',
          requestType: 'Leave',
          steps: [
            {
              order: 1,
              approverType: 'ReportingManager',
              approverRole: null,
              escalationTimeoutMinutes: 720,
              condition: null,
            },
          ],
          updatedAt: null,
        },
        { id: null, requestType: 'Work From Home', steps: [], updatedAt: null },
        { id: null, requestType: 'Expense Claim', steps: [], updatedAt: null },
      ],
    });
    (useUpsertWorkflowMutation as jest.Mock).mockReturnValue([upsertFn, { isLoading: false }]);

    const store = configureStore({ reducer: { ui: uiReducer } });
    render(
      <Provider store={store}>
        <WorkflowsPage />
      </Provider>
    );

    expect(screen.getByText('Approval Workflows')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+ Add Step' }));
    expect(screen.getByText('Step 2')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Approver', { selector: '#approver-type-1' }), {
      target: { value: 'Role' },
    });
    expect(screen.getByLabelText('Role', { selector: '#approver-role-1' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Condition Field', { selector: '#cond-field-1' }), {
      target: { value: 'days' },
    });
    expect(screen.getByLabelText('Operator', { selector: '#cond-op-1' })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Up' })[1]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Down' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[1]);

    fireEvent.click(screen.getByRole('button', { name: 'Save Workflow' }));
    expect(upsertFn).toHaveBeenCalledWith(
      expect.objectContaining({ requestType: 'Leave' })
    );

    const configureButtons = screen.getAllByRole('button', { name: 'Configure' });
    fireEvent.click(configureButtons[1]);
    expect(screen.getByText('Work From Home Workflow')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Timeout (minutes)', { selector: '#timeout-0' }), {
      target: { value: '-5' },
    });
    expect(screen.getByText('Escalation timeout must be at least 1 minute.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Workflow' })).toBeDisabled();
  });

  describe('states and handlers', () => {
    const workflows = [
      {
        id: '1',
        requestType: 'Leave',
        steps: [
          { order: 1, approverType: 'ReportingManager', approverRole: null, escalationTimeoutMinutes: 720, condition: null },
          { order: 2, approverType: 'Role', approverRole: 'HR', escalationTimeoutMinutes: 720, condition: null },
        ],
        updatedAt: null,
      },
      {
        id: '2',
        requestType: 'Work From Home',
        steps: [
          { order: 1, approverType: 'ReportingManager', approverRole: null, escalationTimeoutMinutes: 720, condition: null },
        ],
        updatedAt: null,
      },
      { id: null, requestType: 'Expense Claim', steps: [], updatedAt: null },
    ];
    let upsertFn: jest.Mock;

    const setup = (query: Record<string, unknown> = { data: workflows }) => {
      (useListWorkflowsQuery as jest.Mock).mockReturnValue({ isLoading: false, ...query });
      const store = configureStore({ reducer: { ui: uiReducer } });
      render(
        <Provider store={store}>
          <WorkflowsPage />
        </Provider>
      );
      return store;
    };
    const toasts = (store: ReturnType<typeof setup>) =>
      (store.getState() as { ui: { toasts: { message: string }[] } }).ui.toasts.map(
        (t) => t.message
      );

    beforeEach(() => {
      upsertFn = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
      (useUpsertWorkflowMutation as jest.Mock).mockReturnValue([upsertFn, { isLoading: false }]);
    });

    it('shows loading skeleton', () => {
      setup({ isLoading: true });
      expect(screen.queryByText('Approval Workflows')).not.toBeInTheDocument();
    });

    it('shows error state with retry', () => {
      const refetch = jest.fn();
      setup({ isError: true, refetch });
      fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
      expect(refetch).toHaveBeenCalled();
    });

    it('summarises step counts, approver chains and unconfigured workflows', () => {
      setup();
      expect(screen.getByText('2 steps')).toBeInTheDocument();
      expect(screen.getByText('1 step')).toBeInTheDocument();
      expect(screen.getByText('0 steps')).toBeInTheDocument();
      expect(screen.getByText('Manager → HR')).toBeInTheDocument();
      expect(screen.getByText('Not configured')).toBeInTheDocument();
    });

    it('renders nothing but the builder when there are no workflows', () => {
      setup({ data: undefined });
      expect(screen.queryByRole('button', { name: 'Configure' })).not.toBeInTheDocument();
      expect(screen.getByText('Leave Workflow')).toBeInTheDocument();
    });

    it('filters cards by debounced search and resets', () => {
      jest.useFakeTimers();
      try {
        setup();
        fireEvent.change(screen.getByPlaceholderText('Filter request types...'), {
          target: { value: 'expense' },
        });
        act(() => {
          jest.advanceTimersByTime(300);
        });
        expect(screen.getAllByRole('button', { name: 'Configure' })).toHaveLength(1);

        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        act(() => {
          jest.advanceTimersByTime(300);
        });
        expect(screen.getAllByRole('button', { name: 'Configure' })).toHaveLength(3);
      } finally {
        jest.useRealTimers();
      }
    });

    it('highlights the selected type and saves with a success toast', async () => {
      const store = setup();
      const [leaveBtn, wfhBtn] = screen.getAllByRole('button', { name: 'Configure' });
      expect(leaveBtn).toHaveClass('btn-primary');
      fireEvent.click(wfhBtn);
      expect(wfhBtn).toHaveClass('btn-primary');
      expect(leaveBtn).toHaveClass('btn-secondary');

      fireEvent.click(screen.getByRole('button', { name: 'Save Workflow' }));
      await waitFor(() => expect(toasts(store)).toContain('Work From Home workflow saved'));
      expect(upsertFn).toHaveBeenCalledWith({
        requestType: 'Work From Home',
        steps: [expect.objectContaining({ approverType: 'ReportingManager' })],
      });
    });

    it('does not toast when saving fails', async () => {
      upsertFn.mockReturnValue({ unwrap: jest.fn().mockRejectedValue(new Error('x')) });
      const store = setup();
      fireEvent.click(screen.getByRole('button', { name: 'Save Workflow' }));
      await waitFor(() => expect(upsertFn).toHaveBeenCalled());
      await act(async () => {});
      expect(toasts(store)).toHaveLength(0);
    });
  });
});
