import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RequestForm } from '../components/organisms/RequestForm';
import { ManagerRequestForm } from '../components/organisms/ManagerRequestForm';

const change = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('RequestForm', () => {
  const setup = (props: Partial<React.ComponentProps<typeof RequestForm>> = {}) => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    const onRequestManagerClick = jest.fn();
    render(
      <RequestForm
        hasManager
        isSubmitting={false}
        onSubmit={onSubmit}
        onRequestManagerClick={onRequestManagerClick}
        {...props}
      />
    );
    return { onSubmit, onRequestManagerClick };
  };
  const submitBtn = () => screen.getByRole('button', { name: /Submit Request|Submitting/ });

  it('prompts to request a manager when none assigned', () => {
    const { onRequestManagerClick } = setup({ hasManager: false });
    expect(screen.queryByLabelText('Request Type')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Request Reporting Manager' }));
    expect(onRequestManagerClick).toHaveBeenCalled();
  });

  it('keeps submit disabled until leave form is valid and submits payload', async () => {
    const { onSubmit } = setup();
    expect(submitBtn()).toBeDisabled();
    change('Leave Type', 'Sick');
    change('Start Date', '2026-03-01');
    change('End Date', '2026-03-03');
    expect(submitBtn()).toBeDisabled();
    change('Reason / Details', '  Fever  ');
    expect(submitBtn()).toBeEnabled();
    fireEvent.click(submitBtn());
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        type: 'Leave',
        reason: 'Fever',
        leaveType: 'Sick',
        startDate: '2026-03-01',
        endDate: '2026-03-03',
      })
    );
    await waitFor(() => expect(screen.getByLabelText('Reason / Details')).toHaveValue(''));
    expect(screen.getByLabelText('Start Date')).toHaveValue('');
  });

  it('validates on blur including end before start, and clears fixed errors', () => {
    setup();
    fireEvent.blur(screen.getByLabelText('Start Date'));
    expect(screen.getByText('Start date is required')).toBeInTheDocument();
    fireEvent.blur(screen.getByLabelText('End Date'));
    expect(screen.getByText('End date is required')).toBeInTheDocument();
    fireEvent.blur(screen.getByLabelText('Reason / Details'));
    expect(screen.getByText('Reason must be at least 3 characters')).toBeInTheDocument();

    change('Start Date', '2026-03-05');
    change('End Date', '2026-03-01');
    fireEvent.blur(screen.getByLabelText('Start Date'));
    expect(screen.queryByText('Start date is required')).toBeNull();
    fireEvent.blur(screen.getByLabelText('End Date'));
    expect(screen.getByText('End date cannot be before start date')).toBeInTheDocument();
  });

  it('shows all errors on submit of an empty form and does not call onSubmit', () => {
    const { onSubmit } = setup();
    fireEvent.submit(submitBtn().closest('form')!);
    expect(screen.getByText('Start date is required')).toBeInTheDocument();
    expect(screen.getByText('End date is required')).toBeInTheDocument();
    expect(screen.getByText('Reason must be at least 3 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits Work From Home without leaveType', async () => {
    const { onSubmit } = setup();
    change('Request Type', 'Work From Home');
    expect(screen.queryByLabelText('Leave Type')).toBeNull();
    change('Start Date', '2026-03-01');
    change('End Date', '2026-03-01');
    change('Reason / Details', 'Plumber');
    fireEvent.click(submitBtn());
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        type: 'Work From Home',
        reason: 'Plumber',
        startDate: '2026-03-01',
        endDate: '2026-03-01',
      })
    );
  });

  it('validates and submits expense claims', async () => {
    const { onSubmit } = setup();
    change('Request Type', 'Expense Claim');
    expect(screen.queryByLabelText('Start Date')).toBeNull();
    fireEvent.blur(screen.getByLabelText('Expense Date'));
    fireEvent.blur(screen.getByLabelText('Category'));
    fireEvent.blur(screen.getByLabelText('Amount'));
    expect(screen.getByText('Expense date is required')).toBeInTheDocument();
    expect(screen.getByText('Category is required')).toBeInTheDocument();
    expect(screen.getByText('Amount must be greater than 0')).toBeInTheDocument();

    change('Expense Date', '2026-03-01');
    change('Category', ' Travel ');
    change('Amount', '0');
    change('Reason / Details', 'Cab');
    expect(submitBtn()).toBeDisabled();
    change('Amount', '250');
    expect(submitBtn()).toBeEnabled();
    fireEvent.click(submitBtn());
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        type: 'Expense Claim',
        reason: 'Cab',
        expenseDate: '2026-03-01',
        category: 'Travel',
        amount: 250,
      })
    );
  });

  it('clears errors when the request type changes', () => {
    setup();
    fireEvent.blur(screen.getByLabelText('Start Date'));
    expect(screen.getByText('Start date is required')).toBeInTheDocument();
    change('Request Type', 'Expense Claim');
    change('Request Type', 'Leave');
    expect(screen.queryByText('Start date is required')).toBeNull();
  });

  it('maps server field errors and preserves input on failure', async () => {
    const onSubmit = jest.fn().mockRejectedValue({
      data: { error: { details: [{ field: 'reason', message: 'Reason rejected by server' }] } },
    });
    setup({ onSubmit });
    change('Start Date', '2026-03-01');
    change('End Date', '2026-03-02');
    change('Reason / Details', 'Trip');
    fireEvent.click(submitBtn());
    expect(await screen.findByText('Reason rejected by server')).toBeInTheDocument();
    expect(screen.getByLabelText('Reason / Details')).toHaveValue('Trip');
  });

  it('ignores rejections without error details', async () => {
    const onSubmit = jest.fn().mockRejectedValue(new Error('boom'));
    setup({ onSubmit });
    change('Start Date', '2026-03-01');
    change('End Date', '2026-03-02');
    change('Reason / Details', 'Trip');
    fireEvent.click(submitBtn());
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(screen.getByLabelText('Reason / Details')).toHaveValue('Trip');
    expect(screen.queryByRole('alert')).toBeNull();
  });


  it('shows submitting state', () => {
    setup({ isSubmitting: true });
    expect(screen.getByRole('button', { name: 'Submitting...' })).toBeDisabled();
  });
});

describe('ManagerRequestForm', () => {
  const managers = [{ id: 'm1', name: 'Mia', email: 'mia@x.co' }] as never;
  const setup = (props: Partial<React.ComponentProps<typeof ManagerRequestForm>> = {}) => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    render(
      <ManagerRequestForm
        managers={managers}
        hasPendingRequest={false}
        isSubmitting={false}
        onSubmit={onSubmit}
        {...props}
      />
    );
    return { onSubmit };
  };
  const btn = () => screen.getByRole('button', { name: /Submit Manager Request|Submitting/ });

  it('shows pending notice instead of the form', () => {
    setup({ hasPendingRequest: true });
    expect(screen.getByText(/already have a pending/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('validates on blur and clears manager error on selection', () => {
    setup();
    fireEvent.blur(screen.getByLabelText('Select Manager'));
    expect(screen.getByText('Please select a manager')).toBeInTheDocument();
    change('Select Manager', 'm1');
    expect(screen.queryByText('Please select a manager')).toBeNull();
    fireEvent.blur(screen.getByLabelText('Select Manager'));
    expect(screen.queryByText('Please select a manager')).toBeNull();
    fireEvent.blur(screen.getByLabelText('Reason'));
    expect(screen.getByText('Reason must be at least 3 characters')).toBeInTheDocument();
    change('Select Manager', '');
    expect(screen.getByLabelText('Select Manager')).toHaveValue('');
  });

  it('blocks invalid submit and shows both errors', () => {
    const { onSubmit } = setup();
    expect(btn()).toBeDisabled();
    fireEvent.submit(btn().closest('form')!);
    expect(screen.getByText('Please select a manager')).toBeInTheDocument();
    expect(screen.getByText('Reason must be at least 3 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits and resets the form', async () => {
    const { onSubmit } = setup();
    change('Select Manager', 'm1');
    change('Reason', ' Reorg ');
    expect(btn()).toBeEnabled();
    fireEvent.click(btn());
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ requestedManagerId: 'm1', reason: 'Reorg' })
    );
    await waitFor(() => expect(screen.getByLabelText('Reason')).toHaveValue(''));
    expect(screen.getByLabelText('Select Manager')).toHaveValue('');
  });


  it('maps manager-request field errors and preserves entered values', async () => {
    const onSubmit = jest.fn().mockRejectedValue({
      data: { error: { details: [{ field: 'reason', message: 'Manager reason rejected' }] } },
    });
    setup({ onSubmit });
    change('Select Manager', 'm1');
    change('Reason', 'Transfer');
    fireEvent.click(btn());
    expect(await screen.findByText('Manager reason rejected')).toBeInTheDocument();
    expect(screen.getByLabelText('Reason')).toHaveValue('Transfer');
    expect(screen.getByLabelText('Select Manager')).toHaveValue('m1');
  });

  it('shows submitting state', () => {
    setup({ isSubmitting: true });
    expect(screen.getByRole('button', { name: 'Submitting...' })).toBeDisabled();
  });
});
