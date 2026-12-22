import React, { useState } from 'react';
import {
  useListNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '../../features/notifications/notificationsApi';
import { Button } from '../atoms/Button';

export const NotificationBell: React.FC = () => {
  const [open, setOpen] = useState(false);
  const { data } = useListNotificationsQuery();
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead] = useMarkAllNotificationsReadMutation();

  const unreadCount = data?.unreadCount ?? 0;
  const items = data?.items ?? [];

  return (
    <div className="bell-wrapper">
      <button
        type="button"
        className="bell-button"
        aria-label="Notifications"
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && <span className="bell-badge">{unreadCount}</span>}
      </button>

      {open && (
        <div className="card bell-dropdown" role="region" aria-label="Notifications panel">
          <div className="toolbar" style={{ marginBottom: '0.5rem' }}>
            <strong>Notifications</strong>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => markAllRead()}
              >
                Mark all read
              </Button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="page-meta">No notifications.</p>
          ) : (
            <div className="stack" style={{ gap: '0.5rem' }}>
              {items.slice(0, 6).map((n) => (
                <div
                  key={n.id}
                  className={`bell-item ${n.isRead ? '' : 'bell-item-unread'}`.trim()}
                >
                  <div>
                    <strong>{n.title}</strong>
                    <div className="page-meta">{n.message}</div>
                  </div>
                  {!n.isRead && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => markRead(n.id)}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
