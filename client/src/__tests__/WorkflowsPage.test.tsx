import { render, screen, fireEvent } from '@testing-library/react';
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
});
