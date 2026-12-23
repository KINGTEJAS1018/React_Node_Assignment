import { render, screen, fireEvent } from '@testing-library/react';
import { NotificationBell } from '../components/organisms/NotificationBell';
import {
  useListNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '../features/notifications/notificationsApi';

jest.mock('../features/notifications/notificationsApi', () => ({
  useListNotificationsQuery: jest.fn(),
  useMarkNotificationReadMutation: jest.fn(),
  useMarkAllNotificationsReadMutation: jest.fn(),
}));

describe('NotificationBell', () => {
  it('shows unread count, opens dropdown, and marks notifications read', () => {
    const markReadFn = jest.fn();
    const markAllFn = jest.fn();

    (useListNotificationsQuery as jest.Mock).mockReturnValue({
      data: {
        unreadCount: 1,
        items: [
          {
            id: 'n1',
            title: 'Request Approved',
            message: 'Your leave #2041 was approved.',
            isRead: false,
          },
        ],
      },
    });
    (useMarkNotificationReadMutation as jest.Mock).mockReturnValue([markReadFn]);
    (useMarkAllNotificationsReadMutation as jest.Mock).mockReturnValue([markAllFn]);

    render(<NotificationBell />);

    expect(useListNotificationsQuery).toHaveBeenCalledWith(undefined, { pollingInterval: 30000 });
    expect(screen.getByText('1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect(screen.getByText('Request Approved')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark read' }));
    expect(markReadFn).toHaveBeenCalledWith('n1');

    fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }));
    expect(markAllFn).toHaveBeenCalled();
  });

  it('shows empty state without data and toggles the panel closed', () => {
    (useListNotificationsQuery as jest.Mock).mockReturnValue({ data: undefined });
    (useMarkNotificationReadMutation as jest.Mock).mockReturnValue([jest.fn()]);
    (useMarkAllNotificationsReadMutation as jest.Mock).mockReturnValue([jest.fn()]);

    render(<NotificationBell />);
    const bell = screen.getByRole('button', { name: 'Notifications' });
    fireEvent.click(bell);
    expect(screen.getByText('No notifications.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark all read' })).toBeNull();
    fireEvent.click(bell);
    expect(screen.queryByText('No notifications.')).toBeNull();
  });

  it('shows loading and retryable errors without discarding an existing badge', () => {
    (useListNotificationsQuery as jest.Mock).mockReturnValue({ isLoading: true });
    (useMarkNotificationReadMutation as jest.Mock).mockReturnValue([jest.fn()]);
    (useMarkAllNotificationsReadMutation as jest.Mock).mockReturnValue([jest.fn()]);
    const { rerender } = render(<NotificationBell />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect(screen.getByRole('status')).toHaveTextContent('Loading notifications');

    const refetch = jest.fn();
    (useListNotificationsQuery as jest.Mock).mockReturnValue({
      data: { unreadCount: 2, items: [] },
      isError: true,
      refetch,
    });
    rerender(<NotificationBell />);
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load notifications');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('hides mark-read for read items and shows at most six', () => {
    (useListNotificationsQuery as jest.Mock).mockReturnValue({
      data: {
        unreadCount: 0,
        items: Array.from({ length: 8 }, (_, i) => ({
          id: `n${i}`,
          title: `Title ${i}`,
          message: 'm',
          isRead: true,
        })),
      },
    });
    (useMarkNotificationReadMutation as jest.Mock).mockReturnValue([jest.fn()]);
    (useMarkAllNotificationsReadMutation as jest.Mock).mockReturnValue([jest.fn()]);

    render(<NotificationBell />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect(screen.getAllByText(/^Title /)).toHaveLength(6);
    expect(screen.queryByRole('button', { name: 'Mark read' })).toBeNull();
  });
});
