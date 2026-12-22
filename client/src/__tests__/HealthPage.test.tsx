import { render, screen } from '@testing-library/react';
import { HealthPage } from '../pages/HealthPage';
import { useGetHealthQuery } from '../features/health/healthApi';

jest.mock('../features/health/healthApi', () => ({
  useGetHealthQuery: jest.fn(),
}));

describe('HealthPage', () => {
  it('shows loading state', () => {
    (useGetHealthQuery as jest.Mock).mockReturnValue({ isLoading: true });
    render(<HealthPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Checking system health...');
  });

  it('shows UP badges when healthy', () => {
    (useGetHealthQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      isError: false,
      data: { status: 'UP', server: 'UP', database: 'UP', timestamp: '' },
    });
    render(<HealthPage />);
    expect(screen.getAllByText('UP')).toHaveLength(3);
  });

  it('shows DOWN badge on error', () => {
    (useGetHealthQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      isError: true,
    });
    render(<HealthPage />);
    expect(screen.getByText('DOWN')).toBeInTheDocument();
  });
});
