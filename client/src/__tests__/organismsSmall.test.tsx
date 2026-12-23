import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CommentModal } from '../components/organisms/CommentModal';
import { DelegationList } from '../components/organisms/DelegationList';
import { RecentRequestsList } from '../components/organisms/RecentRequestsList';
import { RoleAwareActionBar } from '../components/organisms/RoleAwareActionBar';
import { DelegationItem } from '../types/delegation.types';
import { RequestItem, RequestPermissions } from '../types/request.types';

describe('CommentModal', () => {
  const setup = (props: Partial<React.ComponentProps<typeof CommentModal>> = {}) => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    render(
      <CommentModal
        title="Reject"
        isOpen
        isSubmitting={false}
        onConfirm={onConfirm}
        onClose={onClose}
        {...props}
      />
    );
    return { onConfirm, onClose };
  };

  it('renders nothing when closed', () => {
    setup({ isOpen: false });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('disables confirm until a comment is entered, then confirms trimmed text', async () => {
    const { onConfirm } = setup();
    const confirm = screen.getByRole('button', { name: 'Confirm' });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Comment (required)'), {
      target: { value: '  too long  ' },
    });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith('too long');
    await waitFor(() => expect(screen.getByLabelText('Comment (required)')).toHaveValue(''));
  });

  it('keeps the comment and displays a server field error when confirmation fails', async () => {
    const onConfirm = jest.fn().mockRejectedValue({
      data: { error: { details: [{ field: 'comment', message: 'Comment rejected' }] } },
    });
    setup({ onConfirm });
    const box = screen.getByLabelText('Comment (required)');
    fireEvent.change(box, { target: { value: 'Please reconsider' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Comment rejected')).toBeInTheDocument();
    expect(box).toHaveValue('Please reconsider');
  });

  it('shows required error on blur and clears it on typing', () => {
    setup();
    const box = screen.getByLabelText('Comment (required)');
    fireEvent.blur(box);
    expect(screen.getByRole('alert')).toHaveTextContent('Comment is required');
    fireEvent.change(box, { target: { value: 'x' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.blur(box);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps error when whitespace typed, and blocks whitespace-only submit', () => {
    const { onConfirm } = setup();
    const box = screen.getByLabelText('Comment (required)');
    fireEvent.blur(box);
    fireEvent.change(box, { target: { value: '   ' } });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.submit(box.closest('form')!);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Comment is required');
  });

  it('shows submitting state and cancels', () => {
    const { onClose } = setup({ isSubmitting: true });
    expect(screen.getByRole('button', { name: 'Submitting...' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('DelegationList', () => {
  const base: DelegationItem = {
    id: 'd1',
    delegatorId: 'me',
    delegatorName: 'Me',
    delegateId: 'u2',
    delegateName: 'Other',
    delegateEmail: null,
    startDate: '2026-01-01T00:00:00Z',
    endDate: '2026-01-05T00:00:00Z',
    isActive: true,
    createdAt: '',
  };

  it('shows empty message', () => {
    render(<DelegationList items={[]} currentUserId="me" onRevoke={jest.fn()} />);
    expect(screen.getByText('No delegations found.')).toBeInTheDocument();
  });

  it('shows revoke only for active delegations owned by current user', () => {
    const onRevoke = jest.fn();
    render(
      <DelegationList
        currentUserId="me"
        onRevoke={onRevoke}
        items={[
          base,
          { ...base, id: 'd2', delegatorId: 'x', delegatorName: 'X' },
          { ...base, id: 'd3', isActive: false },
        ]}
      />
    );
    expect(screen.getAllByText('Active')).toHaveLength(2);
    expect(screen.getByText('Revoked')).toBeInTheDocument();
    const buttons = screen.getAllByRole('button', { name: 'Revoke' });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(onRevoke).toHaveBeenCalledWith('d1');
  });
});

describe('RecentRequestsList', () => {
  const base = {
    id: 'r1',
    requestNumber: 7,
    ownerName: 'Ann',
    type: 'Leave',
    status: 'Pending',
    days: 2,
    reason: 'Trip',
    category: null,
    amount: null,
  } as unknown as RequestItem;

  const renderList = (requests: RequestItem[]) =>
    render(
      <MemoryRouter>
        <RecentRequestsList title="Recent" requests={requests} />
      </MemoryRouter>
    );

  it('shows empty message', () => {
    renderList([]);
    expect(screen.getByText('No recent requests.')).toBeInTheDocument();
  });

  it('renders leave and expense rows with fallbacks', () => {
    renderList([
      base,
      { ...base, id: 'r2', requestNumber: 8, days: null, ownerName: null, reason: 'Rest' },
      {
        ...base,
        id: 'r3',
        requestNumber: 9,
        type: 'Expense Claim',
        category: 'Travel',
        amount: 500,
        status: 'Approved',
      } as RequestItem,
    ]);
    expect(screen.getByText('2 day(s) — Trip')).toBeInTheDocument();
    expect(screen.getByText('— — Rest')).toBeInTheDocument();
    expect(screen.getByText('Employee')).toBeInTheDocument();
    expect(screen.getByText('Travel — ₹500')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /#7 Leave/ })).toHaveAttribute('href', '/requests/r1');
  });
});

describe('RoleAwareActionBar', () => {
  const none: RequestPermissions = {
    canApprove: false,
    canReject: false,
    canSendBack: false,
    canWithdraw: false,
    canResubmit: false,
    canCancel: false,
  };
  const handlers = () => ({
    onApprove: jest.fn(),
    onRejectClick: jest.fn(),
    onSendBackClick: jest.fn(),
    onWithdraw: jest.fn(),
    onResubmitClick: jest.fn(),
    onCancelLeave: jest.fn(),
  });

  it('shows read-only message when no permissions', () => {
    render(<RoleAwareActionBar permissions={none} isBusy={false} {...handlers()} />);
    expect(screen.getByText(/Read-only view/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders and wires every permitted action', () => {
    const h = handlers();
    const all = Object.fromEntries(Object.keys(none).map((k) => [k, true])) as unknown as RequestPermissions;
    render(<RoleAwareActionBar permissions={all} isBusy={false} {...h} />);
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    fireEvent.click(screen.getByRole('button', { name: /Resubmit/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw Request' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel Leave' }));
    Object.values(h).forEach((fn) => expect(fn).toHaveBeenCalledTimes(1));
  });

  it('only renders permitted actions and disables them when busy', () => {
    render(
      <RoleAwareActionBar
        permissions={{ ...none, canApprove: true }}
        isBusy
        {...handlers()}
      />
    );
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
  });
});
