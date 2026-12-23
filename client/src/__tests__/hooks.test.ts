import { renderHook, act } from '@testing-library/react';
import { useDebounce } from '../hooks/useDebounce';
import { usePagination } from '../hooks/usePagination';
import { useFilters } from '../hooks/useFilters';

describe('Custom hooks', () => {
  it('useDebounce updates value after delay', () => {
    jest.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ val }) => useDebounce(val, 200),
      { initialProps: { val: 'a' } }
    );

    expect(result.current).toBe('a');
    rerender({ val: 'ab' });
    expect(result.current).toBe('a');

    act(() => {
      jest.advanceTimersByTime(200);
    });
    expect(result.current).toBe('ab');
    jest.useRealTimers();
  });

  it('usePagination manages page and limit', () => {
    const { result } = renderHook(() => usePagination(1, 5));
    expect(result.current.page).toBe(1);
    expect(result.current.limit).toBe(5);

    act(() => {
      result.current.setPage(3);
      result.current.setLimit(10);
    });
    expect(result.current.page).toBe(3);
    expect(result.current.limit).toBe(10);

    act(() => {
      result.current.resetPage();
    });
    expect(result.current.page).toBe(1);
  });

  it('useDebounce defaults to a 300ms delay', () => {
    jest.useFakeTimers();
    const { result, rerender } = renderHook(({ val }) => useDebounce(val), {
      initialProps: { val: 'a' },
    });
    rerender({ val: 'b' });
    act(() => {
      jest.advanceTimersByTime(299);
    });
    expect(result.current).toBe('a');
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current).toBe('b');
    jest.useRealTimers();
  });

  it('usePagination defaults to page 1 and limit 10', () => {
    const { result } = renderHook(() => usePagination());
    expect(result.current.page).toBe(1);
    expect(result.current.limit).toBe(10);
  });

  it('useFilters starts fresh after unmount and remount', () => {
    const { result, unmount } = renderHook(() => useFilters({ status: '' }));
    act(() => {
      result.current.setSearch('stale');
      result.current.updateFilter('status', 'Pending');
    });
    unmount();
    const remounted = renderHook(() => useFilters({ status: '' }));
    expect(remounted.result.current.search).toBe('');
    expect(remounted.result.current.filters).toEqual({ status: '' });
  });

  it('useFilters updates, debounces search and resets', () => {
    jest.useFakeTimers();
    const initial = { status: '', type: '' };
    const { result } = renderHook(() => useFilters(initial));

    act(() => {
      result.current.setSearch('abc');
      result.current.updateFilter('status', 'Pending');
    });
    expect(result.current.search).toBe('abc');
    expect(result.current.debouncedSearch).toBe('');
    expect(result.current.filters).toEqual({ status: 'Pending', type: '' });

    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect(result.current.debouncedSearch).toBe('abc');

    act(() => {
      result.current.resetFilters();
    });
    expect(result.current.search).toBe('');
    expect(result.current.filters).toEqual(initial);
    jest.useRealTimers();
  });
});
