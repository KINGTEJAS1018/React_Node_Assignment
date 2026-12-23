import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NavBar } from '../components/organisms/NavBar';
import { User, UserRole } from '../types/auth.types';

jest.mock('../components/organisms/NotificationBell', () => ({
  NotificationBell: () => <div data-testid="bell" />,
}));

const makeUser = (role: UserRole, name = 'Ada Lovelace'): User => ({
  id: '1',
  name,
  email: 'a@b.co',
  role,
  managerId: null,
  isActive: true,
  createdAt: '',
});

const renderNav = (user: User | null, onLogout = jest.fn()) =>
  render(
    <MemoryRouter>
      <NavBar user={user} onLogout={onLogout} />
    </MemoryRouter>
  );

const navLabels = () =>
  within(screen.getByRole('navigation', { name: 'Main navigation' }))
    .getAllByRole('link')
    .map((a) => a.textContent);

describe('NavBar', () => {
  it.each([
    ['Employee', ['Dashboard', 'My Requests', 'Health']],
    ['Manager', ['Dashboard', 'Inbox', 'My Requests', 'Delegations', 'Manager', 'Health']],
    ['HR', ['Dashboard', 'Inbox', 'My Requests', 'Delegations', 'Audit', 'HR', 'Health']],
    ['Admin', ['Dashboard', 'Workflows', 'Users', 'Audit', 'Admin', 'Health']],
  ] as Array<[UserRole, string[]]>)('shows %s links', (role, labels) => {
    renderNav(makeUser(role));
    expect(navLabels()).toEqual(labels);
  });

  it('shows user initials, name, role, bell and handles logout', () => {
    const onLogout = jest.fn();
    renderNav(makeUser('Manager', ' ada  byron lovelace'), onLogout);
    expect(screen.getByText('AB')).toBeInTheDocument();
    expect(screen.getByText('ada byron lovelace')).toBeInTheDocument();
    expect(screen.getByText('Manager', { selector: '.badge' })).toBeInTheDocument();
    expect(screen.getByTestId('bell')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
    expect(onLogout).toHaveBeenCalled();
  });

  it('shows login/register and only Health link when logged out', () => {
    renderNav(null);
    expect(navLabels()).toEqual(['Health']);
    expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Login' }).closest('.navbar-auth-links')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Register' })).toHaveAttribute('href', '/register');
    expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull();
    expect(screen.queryByTestId('bell')).toBeNull();
  });

  it('toggles mobile menu and closes it when a link is clicked', () => {
    renderNav(makeUser('Employee'));
    const toggle = screen.getByRole('button', { name: 'Toggle navigation' });
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(nav).not.toHaveClass('navbar-links-open');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(nav).toHaveClass('navbar-links-open');

    fireEvent.click(screen.getByRole('link', { name: 'My Requests' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('link', { name: 'Health' }));
    expect(nav).not.toHaveClass('navbar-links-open');
  });

  it('closes the menu from login and register links', () => {
    renderNav(null);
    const toggle = screen.getByRole('button', { name: 'Toggle navigation' });
    fireEvent.click(toggle);
    expect(screen.getByRole('link', { name: 'Login' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Register' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Login' }).closest('.navbar-right')).toHaveClass('navbar-links-open');
    fireEvent.click(screen.getByRole('link', { name: 'Login' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('link', { name: 'Register' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
});
