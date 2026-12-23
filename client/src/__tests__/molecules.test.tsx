import { render, screen, fireEvent, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import uiReducer, { showToast } from '../features/ui/uiSlice';
import { Badge } from '../components/atoms/Badge';
import { SkeletonLoader } from '../components/atoms/SkeletonLoader';
import { AuditTimeline } from '../components/molecules/AuditTimeline';
import { ConflictNotice } from '../components/molecules/ConflictNotice';
import { EmptyState } from '../components/molecules/EmptyState';
import { ErrorState } from '../components/molecules/ErrorState';
import { FilterBar } from '../components/molecules/FilterBar';
import { FormField } from '../components/molecules/FormField';
import { PasswordField } from '../components/molecules/PasswordField';
import { StatusBadge } from '../components/molecules/StatusBadge';
import { ToastContainer } from '../components/molecules/Toast';
import { RequestStatus } from '../types/request.types';

describe('atoms', () => {
  it('Badge defaults to info variant and accepts others', () => {
    const { rerender } = render(<Badge>x</Badge>);
    expect(screen.getByText('x')).toHaveClass('badge-info');
    rerender(<Badge variant="danger">x</Badge>);
    expect(screen.getByText('x')).toHaveClass('badge-danger');
  });

  it('SkeletonLoader renders 4 rows by default and custom count', () => {
    const { container, rerender } = render(<SkeletonLoader />);
    expect(container.querySelectorAll('.skeleton-row')).toHaveLength(4);
    rerender(<SkeletonLoader rows={2} />);
    expect(container.querySelectorAll('.skeleton-row')).toHaveLength(2);
  });
});

describe('molecules', () => {
  it('AuditTimeline shows empty message', () => {
    render(<AuditTimeline entries={[]} />);
    expect(screen.getByText('No audit entries yet.')).toBeInTheDocument();
  });

  it('AuditTimeline renders optional role, delegate and comment', () => {
    render(
      <AuditTimeline
        entries={[
          {
            id: '1',
            action: 'Approved',
            actorName: 'Ann',
            actorRole: 'Manager',
            onBehalfOfName: 'Bob',
            comment: 'ok',
            createdAt: '2026-01-01T00:00:00Z',
          },
          {
            id: '2',
            action: 'Created',
            actorName: 'Cy',
            actorRole: null,
            comment: null,
            createdAt: '2026-01-02T00:00:00Z',
          },
        ]}
      />
    );
    expect(screen.getByText(/Approved — Ann \(Manager\)/)).toBeInTheDocument();
    expect(screen.getByText('Acted on behalf of Bob')).toBeInTheDocument();
    expect(screen.getByText(/Comment:/)).toHaveTextContent('ok');
    expect(screen.getByText(/Created — Cy/).textContent).not.toContain('(');
    expect(screen.getAllByText(/Acted on behalf/)).toHaveLength(1);
  });

  it('ConflictNotice calls onRefresh', () => {
    const onRefresh = jest.fn();
    render(<ConflictNotice message="Stale" onRefresh={onRefresh} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Stale');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalled();
  });

  it('EmptyState shows action only when label and handler given', () => {
    const onAction = jest.fn();
    const { rerender } = render(<EmptyState title="T" message="M" />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<EmptyState title="T" message="M" actionLabel="Go" />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<EmptyState title="T" message="M" actionLabel="Go" onAction={onAction} />);
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(onAction).toHaveBeenCalled();
  });

  it('ErrorState uses default and custom message and retries', () => {
    const onRetry = jest.fn();
    const { rerender } = render(<ErrorState onRetry={onRetry} />);
    expect(screen.getByText('Failed to load data.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(onRetry).toHaveBeenCalled();
    rerender(<ErrorState message="Boom" onRetry={onRetry} />);
    expect(screen.getByText('Boom')).toBeInTheDocument();
  });

  it('FilterBar minimal renders only search with default placeholder', () => {
    const onSearchChange = jest.fn();
    render(<FilterBar search="" onSearchChange={onSearchChange} />);
    fireEvent.change(screen.getByPlaceholderText('Search...'), { target: { value: 'q' } });
    expect(onSearchChange).toHaveBeenCalledWith('q');
    expect(screen.queryByLabelText('From date')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull();
  });

  it('FilterBar selects, date range and reset', () => {
    const onChange = jest.fn();
    const onStart = jest.fn();
    const onEnd = jest.fn();
    const onReset = jest.fn();
    render(
      <FilterBar
        search=""
        onSearchChange={jest.fn()}
        searchPlaceholder="Find"
        selects={[
          {
            key: 's',
            label: 'Status',
            value: '',
            options: [
              { label: 'All', value: '' },
              { label: 'Pending', value: 'Pending' },
            ],
            onChange,
          },
        ]}
        showDateRange
        onStartDateChange={onStart}
        onEndDateChange={onEnd}
        onReset={onReset}
      />
    );
    expect(screen.getByPlaceholderText('Find')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Pending' } });
    expect(onChange).toHaveBeenCalledWith('Pending');
    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-01-02' } });
    expect(onStart).toHaveBeenCalledWith('2026-01-01');
    expect(onEnd).toHaveBeenCalledWith('2026-01-02');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onReset).toHaveBeenCalled();
  });

  it('FilterBar sort selector and direction control report both values', () => {
    const onChange = jest.fn();
    const props = {
      search: '',
      onSearchChange: jest.fn(),
      sort: {
        sortBy: 'createdAt',
        sortOrder: 'desc' as const,
        options: [
          { label: 'Created date', sortBy: 'createdAt' },
          { label: 'Name', sortBy: 'name' },
        ],
        onChange,
      },
    };
    const { rerender } = render(<FilterBar {...props} />);
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'name' } });
    expect(onChange).toHaveBeenLastCalledWith('name', 'desc');
    fireEvent.click(screen.getByRole('button', { name: 'Sort ascending' }));
    expect(onChange).toHaveBeenLastCalledWith('createdAt', 'asc');
    rerender(<FilterBar {...props} sort={{ ...props.sort, sortOrder: 'asc' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sort descending' }));
    expect(onChange).toHaveBeenLastCalledWith('createdAt', 'desc');
  });

  it('FilterBar date inputs tolerate missing handlers', () => {
    render(<FilterBar search="" onSearchChange={jest.fn()} showDateRange />);
    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-01-02' } });
    expect(screen.getByLabelText('From date')).toHaveValue('');
  });

  it('FormField renders label and error only when provided', () => {
    const { rerender } = render(<FormField id="f" label="Name" />);
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    rerender(<FormField id="f" label="Name" error="Bad" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Bad');
  });

  it('PasswordField toggles visibility and shows error', () => {
    const { rerender } = render(<PasswordField id="p" label="Password" />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(input).toHaveAttribute('type', 'password');
    expect(screen.queryByRole('alert')).toBeNull();
    rerender(<PasswordField id="p" label="Password" error="Required" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Required');
  });

  it.each([
    ['Pending', 'badge-warning'],
    ['Approved', 'badge-success'],
    ['Rejected', 'badge-danger'],
    ['Sent Back', 'badge-purple'],
    ['Withdrawn', 'badge-info'],
    ['Cancelled', 'badge-info'],
  ])('StatusBadge maps %s to %s', (status, cls) => {
    render(<StatusBadge status={status as RequestStatus} />);
    expect(screen.getByText(status)).toHaveClass(cls);
  });
});

describe('ToastContainer', () => {
  const makeStore = () => configureStore({ reducer: { ui: uiReducer } });

  afterEach(() => jest.useRealTimers());

  it('renders nothing without toasts', () => {
    const { container } = render(
      <Provider store={makeStore()}>
        <ToastContainer />
      </Provider>
    );
    expect(container.firstChild).toBeNull();
  });

  it('keeps each toast on its own five-second timer when the stack changes', () => {
    jest.useFakeTimers();
    const store = makeStore();
    render(
      <Provider store={store}>
        <ToastContainer />
      </Provider>
    );
    act(() => store.dispatch(showToast({ type: 'info', message: 'first' })));
    act(() => jest.advanceTimersByTime(2000));
    act(() => store.dispatch(showToast({ type: 'success', message: 'second' })));
    act(() => jest.advanceTimersByTime(3000));
    expect(screen.queryByText('first')).toBeNull();
    expect(screen.getByText('second')).toBeInTheDocument();
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.queryByText('second')).toBeNull();
  });

  it('dismisses manually and auto-dismisses after 5s', () => {
    jest.useFakeTimers();
    const store = makeStore();
    render(
      <Provider store={store}>
        <ToastContainer />
      </Provider>
    );
    act(() => {
      store.dispatch(showToast({ type: 'error', message: 'first' }));
      store.dispatch(showToast({ type: 'success', message: 'second' }));
    });
    expect(screen.getByText('first')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss' })[0]);
    expect(screen.queryByText('first')).toBeNull();

    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.queryByText('second')).toBeNull();
    expect(store.getState().ui.toasts).toHaveLength(0);
  });
});
