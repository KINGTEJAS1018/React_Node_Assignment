import { render, screen, fireEvent } from '@testing-library/react';
import { WorkflowBuilder } from '../components/organisms/WorkflowBuilder';
import { UserEditForm } from '../components/organisms/UserEditForm';
import { DelegationForm } from '../components/organisms/DelegationForm';
import { WorkflowStep } from '../types/workflow.types';
import { AdminUser } from '../types/user.types';

const change = (label: string | RegExp, value: string, index = 0) =>
  fireEvent.change(screen.getAllByLabelText(label)[index], { target: { value } });

const managerStep: WorkflowStep = {
  approverType: 'ReportingManager',
  approverRole: null,
  escalationTimeoutMinutes: 60,
  condition: null,
};
const hrStep: WorkflowStep = {
  approverType: 'Role',
  approverRole: 'HR',
  escalationTimeoutMinutes: 30,
  condition: { field: 'days', operator: 'gt', value: 3 },
};

describe('WorkflowBuilder', () => {
  const setup = (steps: WorkflowStep[], isSaving = false) => {
    const onSave = jest.fn();
    const utils = render(
      <WorkflowBuilder
        requestType="Leave"
        initialSteps={steps}
        isSaving={isSaving}
        onSave={onSave}
      />
    );
    return { onSave, ...utils };
  };
  const initial = [managerStep, hrStep];

  it('starts with a default step when none are provided and saves it', () => {
    const { onSave } = setup([]);
    expect(screen.getByText('Leave Workflow')).toBeInTheDocument();
    expect(screen.getByText('Step 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Timeout (minutes)')).toHaveValue(12);
    expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Save Workflow' }));
    expect(onSave).toHaveBeenCalledWith([
      {
        approverType: 'ReportingManager',
        approverRole: null,
        escalationTimeoutMinutes: 720,
        condition: null,
      },
    ]);
  });

  it('adds and removes steps', () => {
    setup(initial);
    fireEvent.click(screen.getByRole('button', { name: '+ Add Step' }));
    expect(screen.getByText('Step 3')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    expect(screen.queryByText('Step 3')).toBeNull();
    expect(screen.getByText('Step 2')).toBeInTheDocument();
  });

  it('reorders steps and disables edge move buttons', () => {
    const { onSave } = setup(initial);
    const ups = screen.getAllByRole('button', { name: 'Up' });
    const downs = screen.getAllByRole('button', { name: 'Down' });
    expect(ups[0]).toBeDisabled();
    expect(downs[1]).toBeDisabled();

    fireEvent.click(downs[0]);
    expect(screen.getByLabelText('Approver', { selector: '#approver-type-0' })).toHaveValue('Role');
    fireEvent.click(screen.getAllByRole('button', { name: 'Up' })[1]);
    expect(screen.getByLabelText('Approver', { selector: '#approver-type-0' })).toHaveValue(
      'ReportingManager'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save Workflow' }));
    expect(onSave).toHaveBeenCalledWith([managerStep, hrStep]);
  });

  it('switches approver type and role', () => {
    const { onSave } = setup([managerStep]);
    expect(screen.queryByLabelText('Role')).toBeNull();
    change('Approver', 'Role');
    expect(screen.getByLabelText('Role')).toHaveValue('HR');
    change('Role', 'Admin');
    fireEvent.click(screen.getByRole('button', { name: 'Save Workflow' }));
    expect(onSave).toHaveBeenCalledWith([
      expect.objectContaining({ approverType: 'Role', approverRole: 'Admin' }),
    ]);
    change('Approver', 'ReportingManager');
    expect(screen.queryByLabelText('Role')).toBeNull();
  });

  it('edits timeout and rejects values below 1 minute', () => {
    const { onSave } = setup([managerStep]);
    fireEvent.change(screen.getByLabelText('Entry Unit'), { target: { value: 'minutes' } });
    change('Timeout (minutes)', '90');
    expect(screen.getByLabelText('Timeout (minutes)')).toHaveValue(90);
    change('Timeout (minutes)', '');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Escalation timeout must be at least 1 minute.'
    );
    expect(screen.getByRole('button', { name: 'Save Workflow' })).toBeDisabled();
    fireEvent.submit(screen.getByRole('button', { name: 'Save Workflow' }).closest('form')!);
    expect(onSave).not.toHaveBeenCalled();
    change('Timeout (minutes)', '1.5');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Escalation timeout must be at least 1 minute.'
    );
    expect(screen.getByRole('button', { name: 'Save Workflow' })).toBeDisabled();
  });

  it('displays existing whole-hour values and converts edited hours to API minutes', () => {
    const { onSave } = setup([managerStep]);
    expect(screen.getByLabelText('Timeout (minutes)')).toHaveValue(1);
    change('Timeout (minutes)', '1.5');
    fireEvent.click(screen.getByRole('button', { name: 'Save Workflow' }));
    expect(onSave).toHaveBeenCalledWith([
      expect.objectContaining({ escalationTimeoutMinutes: 90 }),
    ]);
    fireEvent.change(screen.getByLabelText('Entry Unit'), { target: { value: 'minutes' } });
    expect(screen.getByLabelText('Timeout (minutes)')).toHaveValue(90);
  });

  it('edits conditions: field, operator, value and clearing', () => {
    const { onSave } = setup([managerStep]);
    expect(screen.queryByLabelText('Operator')).toBeNull();
    change('Condition Field', 'amount');
    expect(screen.getByLabelText('Operator')).toHaveValue('gt');
    expect(screen.getByLabelText('Value')).toHaveValue(3);
    change('Operator', 'lte');
    change('Value', '500');
    change('Condition Field', 'days');
    fireEvent.click(screen.getByRole('button', { name: 'Save Workflow' }));
    expect(onSave).toHaveBeenCalledWith([
      expect.objectContaining({ condition: { field: 'days', operator: 'lte', value: 500 } }),
    ]);
    change('Condition Field', '');
    expect(screen.queryByLabelText('Operator')).toBeNull();
  });

  it('shows existing condition values', () => {
    setup([hrStep]);
    expect(screen.getByLabelText('Condition Field')).toHaveValue('days');
    expect(screen.getByLabelText('Value')).toHaveValue(3);
  });

  it('falls back to defaults for a partially specified condition', () => {
    const { onSave } = setup([
      { ...managerStep, condition: { field: 'days', operator: null, value: null } },
    ]);
    expect(screen.getByLabelText('Operator')).toHaveValue('gt');
    expect(screen.getByLabelText('Value')).toHaveValue(0);
    change('Condition Field', 'amount');
    fireEvent.click(screen.getByRole('button', { name: 'Save Workflow' }));
    expect(onSave).toHaveBeenCalledWith([
      expect.objectContaining({ condition: { field: 'amount', operator: 'gt', value: 3 } }),
    ]);
  });


  it('maps delegation server errors and keeps entered values after failure', async () => {
    const onSubmit = jest.fn().mockRejectedValue({
      data: { error: { details: [{ field: 'endDate', message: 'Date range rejected' }] } },
    });
    render(
      <DelegationForm candidates={[{ id: 'c1', name: 'Cal', email: 'c@x.co', role: 'Manager' }]} isSubmitting={false} onSubmit={onSubmit} />
    );
    change('Delegate To', 'c1');
    change('Start Date', '2026-05-10');
    change('End Date', '2026-05-12');
    fireEvent.click(screen.getByRole('button', { name: 'Delegate Authority' }));
    expect(await screen.findByText('Date range rejected')).toBeInTheDocument();
    expect(screen.getByLabelText('Delegate To')).toHaveValue('c1');
    expect(screen.getByLabelText('Start Date')).toHaveValue('2026-05-10');
    expect(screen.getByLabelText('End Date')).toHaveValue('2026-05-12');
  });

  it('shows saving state', () => {
    setup(initial, true);
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();
  });

  it('clears stale role validation when the user edits a step', () => {
    const { onSave } = setup([{ ...hrStep, approverRole: null }]);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please select a role for each Role-based step.'
    );
    fireEvent.submit(screen.getByRole('button', { name: 'Save Workflow' }).closest('form')!);
    expect(onSave).not.toHaveBeenCalled();
    change('Role', 'Admin');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save Workflow' }));
    expect(onSave).toHaveBeenCalledWith([
      expect.objectContaining({ approverType: 'Role', approverRole: 'Admin' }),
    ]);
  });

  it('resets steps when initialSteps change', () => {
    const { rerender } = setup([managerStep]);
    change('Timeout (minutes)', '5');
    rerender(
      <WorkflowBuilder
        requestType="Work From Home"
        initialSteps={[hrStep]}
        isSaving={false}
        onSave={jest.fn()}
      />
    );
    expect(screen.getByText('Work From Home Workflow')).toBeInTheDocument();
    expect(screen.getByLabelText('Timeout (minutes)')).toHaveValue(30);
  });
});

describe('UserEditForm', () => {
  const user: AdminUser = {
    id: 'u1',
    name: 'Una',
    email: 'u@x.co',
    role: 'Employee',
    managerId: null,
    managerName: null,
    leaveBalance: 10,
    isActive: true,
    createdAt: '',
  };
  const mgr: AdminUser = { ...user, id: 'u2', name: 'Max', role: 'Manager' };

  it('saves edited values, excluding self from managers', () => {
    const onSave = jest.fn();
    render(
      <UserEditForm user={user} allUsers={[user, mgr]} isSaving={false} onSave={onSave} onCancel={jest.fn()} />
    );
    expect(screen.getByText('Edit User: Una')).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Una/ })).toBeNull();
    change('Role', 'HR');
    change('Reporting Manager', 'u2');
    change('Leave Balance (days)', '-5');
    expect(screen.getByLabelText('Leave Balance (days)')).toHaveValue(0);
    change('Leave Balance (days)', '12');
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(onSave).toHaveBeenCalledWith({ id: 'u1', role: 'HR', managerId: 'u2', leaveBalance: 12 });
  });

  it('sends null manager when none and preselects existing manager', () => {
    const onSave = jest.fn();
    const { unmount } = render(
      <UserEditForm user={{ ...user, managerId: 'u2' }} allUsers={[user, mgr]} isSaving={false} onSave={onSave} onCancel={jest.fn()} />
    );
    expect(screen.getByLabelText('Reporting Manager')).toHaveValue('u2');
    change('Reporting Manager', '');
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ managerId: null }));
    unmount();
  });

  it('cancels and shows saving state', () => {
    const onCancel = jest.fn();
    render(
      <UserEditForm user={user} allUsers={[user]} isSaving onSave={jest.fn()} onCancel={onCancel} />
    );
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('DelegationForm', () => {
  const candidates = [{ id: 'c1', name: 'Cal', email: 'c@x.co', role: 'Manager' as const }];
  const setup = (isSubmitting = false) => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    render(<DelegationForm candidates={candidates} isSubmitting={isSubmitting} onSubmit={onSubmit} />);
    return { onSubmit };
  };
  const btn = () => screen.getByRole('button', { name: /Delegate Authority|Saving/ });

  it('validates on blur', () => {
    setup();
    fireEvent.blur(screen.getByLabelText('Delegate To'));
    fireEvent.blur(screen.getByLabelText('Start Date'));
    fireEvent.blur(screen.getByLabelText('End Date'));
    expect(screen.getByText('Please select a delegate user')).toBeInTheDocument();
    expect(screen.getByText('Start date is required')).toBeInTheDocument();
    expect(screen.getByText('End date is required')).toBeInTheDocument();

    change('Delegate To', 'c1');
    expect(screen.queryByText('Please select a delegate user')).toBeNull();
    fireEvent.blur(screen.getByLabelText('Delegate To'));
    change('Start Date', '2026-05-10');
    fireEvent.blur(screen.getByLabelText('Start Date'));
    expect(screen.queryByText('Start date is required')).toBeNull();
    change('End Date', '2026-05-01');
    fireEvent.blur(screen.getByLabelText('End Date'));
    expect(screen.getByText('End date cannot be before start date')).toBeInTheDocument();
    change('End Date', '2026-05-12');
    fireEvent.blur(screen.getByLabelText('End Date'));
    expect(screen.queryByRole('alert')).toBeNull();
    change('Delegate To', '');
    expect(screen.getByLabelText('Delegate To')).toHaveValue('');
  });

  it('blocks submit when invalid, and submits then resets when valid', async () => {
    const { onSubmit } = setup();
    expect(btn()).toBeDisabled();
    fireEvent.submit(btn().closest('form')!);
    expect(screen.getByText('Please select a delegate user')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    change('Delegate To', 'c1');
    change('Start Date', '2026-05-10');
    change('End Date', '2026-05-12');
    expect(btn()).toBeEnabled();
    fireEvent.click(btn());
    expect(onSubmit).toHaveBeenCalledWith({
      delegateId: 'c1',
      startDate: '2026-05-10',
      endDate: '2026-05-12',
    });
    expect(await screen.findByDisplayValue('Choose user...')).toBeInTheDocument();
    expect(screen.getByLabelText('Start Date')).toHaveValue('');
  });

  it('shows saving state', () => {
    setup(true);
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();
  });
});
