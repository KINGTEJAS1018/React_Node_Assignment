import { UserRole } from '../../types/auth.types';

export const ROLE_LINKS: Record<UserRole, Array<{ to: string; label: string }>> = {
  Employee: [
    { to: '/', label: 'Dashboard' },
    { to: '/requests', label: 'My Requests' },
  ],
  Manager: [
    { to: '/', label: 'Dashboard' },
    { to: '/inbox', label: 'Inbox' },
    { to: '/requests', label: 'My Requests' },
    { to: '/delegations', label: 'Delegations' },
    { to: '/manager', label: 'Manager' },
  ],
  HR: [
    { to: '/', label: 'Dashboard' },
    { to: '/inbox', label: 'Inbox' },
    { to: '/requests', label: 'My Requests' },
    { to: '/delegations', label: 'Delegations' },
    { to: '/audit', label: 'Audit' },
    { to: '/hr', label: 'HR' },
  ],
  Admin: [
    { to: '/', label: 'Dashboard' },
    { to: '/workflows', label: 'Workflows' },
    { to: '/users', label: 'Users' },
    { to: '/audit', label: 'Audit' },
    { to: '/admin', label: 'Admin' },
  ],
};
