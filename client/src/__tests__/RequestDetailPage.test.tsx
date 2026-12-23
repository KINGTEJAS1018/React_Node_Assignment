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

describe('RequestDetailPage, AuditTimeline, CommentModal & ConflictNotice', () => {
  const baseDetail = {
    request: {
      id: 'r1',
      requestNumber: 2041,
      version: 1,
      ownerId: 'u1',
      ownerName: 'Alex Smith',
      type: 'Leave',
      status: 'Pending',
      leaveType: 'Casual',
      startDate: '2026-12-25',
      endDate: '2026-12-27',
      days: 3,
      reason: 'Holiday trip',
      currentStepIndex: 0,
      steps: [
        { order: 1, approverType: 'ReportingManager', approverName: 'Priya Nair', status: 'Pending', escalated: false },
      ],
      createdAt: '2026-12-15T09:00:00.000Z',
    },
    auditTrail: [
      {
        id: 'a1',
        action: 'Approved',
        actorName: 'Rohan',
        actorRole: 'Manager',
        onBehalfOfName: 'Priya Nair',
        comment: 'Looks good',
        createdAt: '2026-12-16T10:00:00.000Z',
      },
    ],
    permissions: {
      canApprove: true,
      canReject: true,
      canSendBack: true,
      canWithdraw: false,
      canResubmit: false,
      canCancel: false,
    },
  };

  beforeEach(() => {
    (useRejectRequestMutation as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) }),
      { isLoading: false },
    ]);
    (useSendBackRequestMutation as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) }),
      { isLoading: false },
    ]);
    (useWithdrawRequestMutation as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) }),
      { isLoading: false },
    ]);
    (useCancelRequestMutation as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) }),
      { isLoading: false },
    ]);
    (useResubmitRequestMutation as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) }),
      { isLoading: false },
    ]);
  });

  it('shows AuditTimeline with on-behalf-of and displays ConflictNotice on 409', async () => {
    const refetch = jest.fn();
    (useGetRequestByIdQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: baseDetail,
      refetch,
    });
    const approveFn = jest.fn().mockReturnValue({
      unwrap: jest.fn().mockRejectedValue({ status: 409 }),
    });
    (useApproveRequestMutation as jest.Mock).mockReturnValue([approveFn, { isLoading: false }]);

    const store = configureStore({ reducer: { ui: uiReducer } });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/requests/r1']}>
          <Routes>
            <Route path="/requests/:id" element={<RequestDetailPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText(/Acted on behalf of Priya Nair/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => {
      expect(
        screen.getByText('This request was updated by another user. Refreshing latest state.')
      ).toBeInTheDocument();
    });
    expect(refetch).toHaveBeenCalled();

    // Open reject modal and require comment
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    fireEvent.blur(screen.getByLabelText('Comment (required)'));
    expect(screen.getByText('Comment is required')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Comment (required)'), {
      target: { value: 'Missing info' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByLabelText('Comment (required)')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Send Back' }));
    fireEvent.change(screen.getByLabelText('Comment (required)'), {
      target: { value: 'Please update' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByLabelText('Comment (required)')).not.toBeInTheDocument());
  });

  it('supports Sent Back edit-and-resubmit and Cancel Leave for owner', async () => {
    const resubmitFn = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
    const cancelFn = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
    (useApproveRequestMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
    (useResubmitRequestMutation as jest.Mock).mockReturnValue([resubmitFn, { isLoading: false }]);
    (useCancelRequestMutation as jest.Mock).mockReturnValue([cancelFn, { isLoading: false }]);

    (useGetRequestByIdQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        ...baseDetail,
        request: { ...baseDetail.request, status: 'Sent Back' },
        permissions: {
          canApprove: false,
          canReject: false,
          canSendBack: false,
          canWithdraw: true,
          canResubmit: true,
          canCancel: true,
        },
      },
      refetch: jest.fn(),
    });

    const store = configureStore({ reducer: { ui: uiReducer } });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/requests/r1']}>
          <Routes>
            <Route path="/requests/:id" element={<RequestDetailPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Edit & Resubmit/i }));
    fireEvent.change(screen.getByLabelText('Reason'), {
      target: { value: 'Updated holiday trip' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Resubmit' }));
    await waitFor(() => expect(screen.queryByText('Edit & Resubmit Request')).not.toBeInTheDocument());
    expect(resubmitFn).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel Leave' }));
    await waitFor(() => expect(cancelFn).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Withdraw Request' }));
    await waitFor(() => expect(store.getState().ui.toasts.length).toBeGreaterThan(0));
  });

  it('shows read-only message when user has no permitted actions', () => {
    (useGetRequestByIdQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        ...baseDetail,
        request: { ...baseDetail.request, status: 'Approved', amount: 500, category: 'Travel', days: null },
        permissions: {
          canApprove: false,
          canReject: false,
          canSendBack: false,
          canWithdraw: false,
          canResubmit: false,
          canCancel: false,
        },
      },
      refetch: jest.fn(),
    });
    const store = configureStore({ reducer: { ui: uiReducer } });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/requests/r1']}>
          <Routes>
            <Route path="/requests/:id" element={<RequestDetailPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByText(/Read-only view/i)).toBeInTheDocument();
  });
});
