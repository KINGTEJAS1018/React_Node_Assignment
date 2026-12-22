import { useState, useCallback, useEffect } from 'react';
import { useDebounce } from './useDebounce';

export function useFilters<T extends Record<string, string>>(initialFilters: T) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<T>(initialFilters);
  const debouncedSearch = useDebounce(search, 300);

  const updateFilter = useCallback((key: keyof T, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setSearch('');
    setFilters(initialFilters);
  }, [initialFilters]);

  useEffect(() => {
    return () => {
      setSearch('');
      setFilters(initialFilters);
    };
  }, [initialFilters]);

  return {
    search,
    debouncedSearch,
    setSearch,
    filters,
    updateFilter,
    resetFilters,
  };
}
