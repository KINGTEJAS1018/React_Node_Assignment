import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import uiReducer from '../features/ui/uiSlice';
import { RequestDetailPage } from '../pages/RequestDetailPage';
import {
  useApproveRequestMutation,
  useCancelRequestMutation,
  useGetRequestByIdQuery,
  useRejectRequestMutation,
  useResubmitRequestMutation,
  useSendBackRequestMutation,
  useWithdrawRequestMutation,
} from '../features/requests/requestsApi';

jest.mock('../features/requests/requestsApi', () => ({
  useGetRequestByIdQuery: jest.fn(),
  useApproveRequestMutation: jest.fn(),
  useRejectRequestMutation: jest.fn(),
  useSendBackRequestMutation: jest.fn(),
  useWithdrawRequestMutation: jest.fn(),
  useCancelRequestMutation: jest.fn(),
  useResubmitRequestMutation: jest.fn(),
}));

const noPerms = {
  canApprove: false,
  canReject: false,
  canSendBack: false,
  canWithdraw: false,
  canResubmit: false,
  canCancel: false,
};

const baseRequest = {
  id: 'r1',
  requestNumber: 5,
  version: 3,
  type: 'Leave',
  status: 'Pending',
  leaveType: 'Casual',
  startDate: '2026-12-25T00:00:00.000Z',
  endDate: '2026-12-27T00:00:00.000Z',
  days: 3,
  reason: 'Trip',
  currentStepIndex: 1,
  steps: [
    { order: 1, approverName: 'Priya', status: 'Approved', escalated: false },
    { order: 2, approverRole: 'HR', status: 'Pending', escalated: true },
    { order: 3, status: 'Pending', escalated: false },
  ],
  createdAt: '2026-12-15T09:00:00.000Z',
};

type Fn = jest.Mock;

describe('RequestDetailPage actions and states', () => {
  let refetch: Fn;
  let fns: Record<string, Fn>;

  const ok = () => jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
  const failing = (err: unknown) =>
    jest.fn().mockReturnValue({ unwrap: jest.fn().mockRejectedValue(err) });

  const wire = () => {
    (useApproveRequestMutation as jest.Mock).mockReturnValue([fns.approve, { isLoading: false }]);
    (useRejectRequestMutation as jest.Mock).mockReturnValue([fns.reject, { isLoading: false }]);
    (useSendBackRequestMutation as jest.Mock).mockReturnValue([fns.sendBack, { isLoading: false }]);
    (useWithdrawRequestMutation as jest.Mock).mockReturnValue([fns.withdraw, { isLoading: false }]);
    (useCancelRequestMutation as jest.Mock).mockReturnValue([fns.cancel, { isLoading: false }]);
    (useResubmitRequestMutation as jest.Mock).mockReturnValue([fns.resubmit, { isLoading: false }]);
  };

  const detail = (
    request: Record<string, unknown> = {},
    permissions: Record<string, boolean> = {}
  ) => {
    (useGetRequestByIdQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        request: { ...baseRequest, ...request },
        auditTrail: [],
        permissions: { ...noPerms, ...permissions },
      },
      refetch,
    });
  };

  const renderPage = (path = '/requests/r1') => {
    const store = configureStore({ reducer: { ui: uiReducer } });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/requests/:id" element={<RequestDetailPage />} />
            <Route path="/requests" element={<RequestDetailPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    return store;
  };

  const toasts = (store: ReturnType<typeof renderPage>) =>
    (store.getState() as { ui: { toasts: { message: string }[] } }).ui.toasts.map(
      (t) => t.message
    );

  beforeEach(() => {
    jest.clearAllMocks();
    refetch = jest.fn();
    fns = {
      approve: ok(),
      reject: ok(),
      sendBack: ok(),
      withdraw: ok(),
      cancel: ok(),
      resubmit: ok(),
    };
    wire();
  });

  it('shows loading skeleton', () => {
    (useGetRequestByIdQuery as jest.Mock).mockReturnValue({ isLoading: true });
    renderPage();
    expect(screen.queryByText(/Workflow Steps/)).not.toBeInTheDocument();
  });

  it('shows error state with retry', () => {
    (useGetRequestByIdQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      isError: true,
      refetch,
    });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('shows not-found when there is no data, and skips the query without an id', () => {
    (useGetRequestByIdQuery as jest.Mock).mockReturnValue({ isLoading: false });
    renderPage('/requests');
    expect(screen.getByText('Request not found.')).toBeInTheDocument();
    expect(useGetRequestByIdQuery).toHaveBeenCalledWith(undefined, { skip: true });
  });

  it('renders steps with current and escalated markers and fallback names', () => {
    detail();
    renderPage();
    expect(screen.getByText(/Step 1: Priya/)).not.toHaveTextContent('(Current)');
    expect(screen.getByText(/Step 2: HR/)).toHaveTextContent('(Current) • Escalated');
    expect(screen.getByText(/Step 3: Manager/)).toBeInTheDocument();
    expect(screen.getByText(/Raised by Employee/)).toBeInTheDocument();
  });

  it('omits step markers and duration for non-pending requests without days', () => {
    detail({ status: 'Approved', days: null, startDate: null, endDate: null, ownerName: 'Zed' });
    renderPage();
    expect(screen.queryByText(/Current/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Duration/)).not.toBeInTheDocument();
    expect(screen.getByText(/Raised by Zed/)).toBeInTheDocument();
  });

  it('shows duration without dates and expense amount', () => {
    detail({ startDate: null, endDate: null, amount: 250, category: 'Food' });
    renderPage();
    expect(screen.getByText(/Duration: 3 day\(s\)/)).toBeInTheDocument();
    expect(screen.getByText('Amount: ₹250 (Food)')).toBeInTheDocument();
  });

  it('approves with the current version and toasts', async () => {
    detail({}, { canApprove: true });
    const store = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(toasts(store)).toContain('Request approved'));
    expect(fns.approve).toHaveBeenCalledWith({ id: 'r1', version: 3 });
  });

  it('ignores non-409 errors without conflict notice', async () => {
    fns.approve = failing({ status: 500 });
    wire();
    detail({}, { canApprove: true });
    const store = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(fns.approve).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(toasts(store)).toHaveLength(0);
    expect(refetch).not.toHaveBeenCalled();
  });

  it('rejects with a comment, toasts and closes the modal', async () => {
    detail({}, { canReject: true });
    const store = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    fireEvent.change(screen.getByLabelText('Comment (required)'), { target: { value: 'No' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(toasts(store)).toContain('Request rejected'));
    expect(fns.reject).toHaveBeenCalledWith({ id: 'r1', comment: 'No', version: 3 });
    await waitFor(() => expect(screen.queryByLabelText('Comment (required)')).not.toBeInTheDocument());
  });

  it('sends back with a comment and toasts', async () => {
    detail({}, { canSendBack: true });
    const store = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Send Back' }));
    fireEvent.change(screen.getByLabelText('Comment (required)'), { target: { value: 'Fix' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(toasts(store)).toContain('Request sent back'));
    expect(fns.sendBack).toHaveBeenCalledWith({ id: 'r1', comment: 'Fix', version: 3 });
  });

  it('keeps modal open and shows server conflict message when reject returns 409', async () => {
    fns.reject = failing({ status: 409, data: { error: { message: 'Request is no longer actionable' } } });
    wire();
    detail({}, { canReject: true });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    fireEvent.change(screen.getByLabelText('Comment (required)'), { target: { value: 'No' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Request is no longer actionable')).toBeInTheDocument();
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Comment (required)')).toHaveValue('No');

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(screen.queryByText('Request is no longer actionable')).not.toBeInTheDocument();
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it('closes the comment modal on Cancel', () => {
    detail({}, { canSendBack: true });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Send Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText('Comment (required)')).not.toBeInTheDocument();
  });

  it('withdraws and toasts; 409 on withdraw triggers refetch', async () => {
    detail({}, { canWithdraw: true });
    const store = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw Request' }));
    await waitFor(() => expect(toasts(store)).toContain('Request withdrawn'));
    expect(fns.withdraw).toHaveBeenCalledWith('r1');

    fns.withdraw.mockReturnValue({ unwrap: jest.fn().mockRejectedValue({ status: 409 }) });
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw Request' }));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('cancels leave and toasts; 409 shows conflict', async () => {
    detail({}, { canCancel: true });
    const store = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel Leave' }));
    await waitFor(() =>
      expect(toasts(store)).toContain('Leave cancelled and balance restored')
    );
    expect(fns.cancel).toHaveBeenCalledWith({ id: 'r1', version: 3 });

    fns.cancel.mockReturnValue({ unwrap: jest.fn().mockRejectedValue({ status: 409 }) });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel Leave' }));
    expect(await screen.findByText(/updated by another user/)).toBeInTheDocument();
  });

  it('resubmits a leave with prefilled dates, then hides the form', async () => {
    detail({ status: 'Sent Back' }, { canResubmit: true });
    const store = renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Edit & Resubmit/i }));
    expect(screen.getByLabelText('Start Date')).toHaveValue('2026-12-25');
    expect(screen.getByLabelText('End Date')).toHaveValue('2026-12-27');
    expect(screen.queryByLabelText('Amount')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Leave Type'), { target: { value: 'Annual' } });
    fireEvent.blur(screen.getByLabelText('Leave Type'));
    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2026-12-26' } });
    fireEvent.blur(screen.getByLabelText('Start Date'));
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2026-12-28' } });
    fireEvent.blur(screen.getByLabelText('End Date'));
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: '  New reason ' } });
    fireEvent.blur(screen.getByLabelText('Reason'));
    fireEvent.click(screen.getByRole('button', { name: 'Resubmit' }));

    await waitFor(() => expect(toasts(store)).toContain('Request resubmitted'));
    expect(fns.resubmit).toHaveBeenCalledWith({
      id: 'r1',
      version: 3,
      payload: expect.objectContaining({
        type: 'Leave',
        leaveType: 'Annual',
        startDate: '2026-12-26',
        endDate: '2026-12-28',
        reason: 'New reason',
      }),
    });
    expect(screen.queryByText('Edit & Resubmit Request')).not.toBeInTheDocument();
  });

  it('resubmits an expense claim with amount and expense date', async () => {
    detail(
      {
        type: 'Expense Claim',
        status: 'Sent Back',
        amount: 400,
        category: 'Travel',
        expenseDate: '2026-12-10T00:00:00.000Z',
        leaveType: null,
        startDate: null,
        endDate: null,
        days: null,
      },
      { canResubmit: true }
    );
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Edit & Resubmit/i }));
    expect(screen.queryByLabelText('Start Date')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Amount')).toHaveValue(400);
    fireEvent.change(screen.getByLabelText('Expense Date'), { target: { value: '2026-12-11' } });
    fireEvent.blur(screen.getByLabelText('Expense Date'));
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Meals' } });
    fireEvent.blur(screen.getByLabelText('Category'));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '450' } });
    fireEvent.blur(screen.getByLabelText('Amount'));
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Business travel' } });
    fireEvent.blur(screen.getByLabelText('Reason'));
    fireEvent.click(screen.getByRole('button', { name: 'Resubmit' }));
    await waitFor(() => expect(fns.resubmit).toHaveBeenCalled());
    expect(fns.resubmit.mock.calls[0][0].payload).toEqual(
      expect.objectContaining({
        type: 'Expense Claim',
        amount: 450,
        expenseDate: '2026-12-11',
        category: 'Meals',
        reason: 'Business travel',
      })
    );
  });




  it('resubmits edited Work From Home fields with the required type and version', async () => {
    detail(
      {
        type: 'Work From Home',
        status: 'Sent Back',
        leaveType: null,
        startDate: '2026-12-25T00:00:00.000Z',
        endDate: '2026-12-27T00:00:00.000Z',
        expenseDate: null,
        category: null,
        amount: null,
      },
      { canResubmit: true }
    );
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Edit & Resubmit/i }));
    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2026-12-26' } });
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2026-12-28' } });
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Home repair' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resubmit' }));
    await waitFor(() => expect(fns.resubmit).toHaveBeenCalled());
    expect(fns.resubmit).toHaveBeenCalledWith({
      id: 'r1',
      version: 3,
      payload: {
        type: 'Work From Home',
        startDate: '2026-12-26',
        endDate: '2026-12-28',
        reason: 'Home repair',
      },
    });
  });

  it('validates required resubmit fields inline and blocks invalid submissions', () => {
    detail({ status: 'Sent Back', startDate: null, endDate: null, reason: 'x' }, { canResubmit: true });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Edit & Resubmit/i }));
    const submit = screen.getByRole('button', { name: 'Resubmit' });
    expect(submit).toBeDisabled();
    fireEvent.blur(screen.getByLabelText('Start Date'));
    expect(screen.getByText('Start date is required')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2026-12-28' } });
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2026-12-26' } });
    fireEvent.blur(screen.getByLabelText('End Date'));
    expect(screen.getByText('End date cannot be before start date')).toBeInTheDocument();
    expect(submit).toBeDisabled();
    fireEvent.submit(submit.closest('form')!);
    expect(fns.resubmit).not.toHaveBeenCalled();
  });

  it('keeps resubmit values and displays server validation field errors', async () => {
    fns.resubmit = failing({
      status: 400,
      data: { error: { details: [{ field: 'reason', message: 'Reason needs more detail' }] } },
    });
    wire();
    detail({ status: 'Sent Back' }, { canResubmit: true });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Edit & Resubmit/i }));
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Updated reason' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resubmit' }));
    expect(await screen.findByText('Reason needs more detail')).toBeInTheDocument();
    expect(screen.getByLabelText('Reason')).toHaveValue('Updated reason');
    expect(screen.getByText('Edit & Resubmit Request')).toBeInTheDocument();
  });

  it('keeps the resubmit form open on 409 and can be cancelled', async () => {
    fns.resubmit = failing({ status: 409 });
    wire();
    detail({ status: 'Sent Back', startDate: null, endDate: null }, { canResubmit: true });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Edit & Resubmit/i }));
    expect(screen.getByLabelText('Start Date')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2026-12-26' } });
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2026-12-28' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resubmit' }));
    expect(await screen.findByText(/updated by another user/)).toBeInTheDocument();
    expect(screen.getByText('Edit & Resubmit Request')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Edit & Resubmit Request')).not.toBeInTheDocument();
  });
});
