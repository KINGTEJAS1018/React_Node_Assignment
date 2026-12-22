import { renderHook, act } from '@testing-library/react';
import { useDebounce } from '../hooks/useDebounce';
import { usePagination } from '../hooks/usePagination';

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
});
