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

    expect(screen.getByText('1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect(screen.getByText('Request Approved')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark read' }));
    expect(markReadFn).toHaveBeenCalledWith('n1');

    fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }));
    expect(markAllFn).toHaveBeenCalled();
  });
});
