import { render, screen, fireEvent } from '@testing-library/react';
import { Pagination } from '../components/molecules/Pagination';

describe('Pagination', () => {
  it('renders nothing when total is 0', () => {
    const { container } = render(
      <Pagination
        pagination={{ page: 1, limit: 10, total: 0, totalPages: 1 }}
        onPageChange={jest.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders page info and calls onPageChange', () => {
    const onPageChange = jest.fn();
    render(
      <Pagination
        pagination={{ page: 2, limit: 10, total: 30, totalPages: 3 }}
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText('Page 2 of 3 (30 total)')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Previous'));
    expect(onPageChange).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByText('Next'));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });
});
