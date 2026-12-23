import React from 'react';
import { Button } from '../atoms/Button';

export interface FilterSelectOption {
  label: string;
  value: string;
}

export interface FilterSelectConfig {
  key: string;
  label: string;
  value: string;
  options: FilterSelectOption[];
  onChange: (value: string) => void;
}

export interface FilterSortOption {
  label: string;
  sortBy: string;
}

export interface FilterSortConfig {
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  options: FilterSortOption[];
  onChange: (sortBy: string, sortOrder: 'asc' | 'desc') => void;
}

interface FilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  selects?: FilterSelectConfig[];
  sort?: FilterSortConfig;
  showDateRange?: boolean;
  startDate?: string;
  endDate?: string;
  onStartDateChange?: (value: string) => void;
  onEndDateChange?: (value: string) => void;
  onReset?: () => void;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  search,
  onSearchChange,
  searchPlaceholder = 'Search...',
  selects = [],
  sort,
  showDateRange = false,
  startDate = '',
  endDate = '',
  onStartDateChange,
  onEndDateChange,
  onReset,
}) => {
  return (
    <div className="filter-bar" role="search">
      <input
        type="search"
        className="form-input"
        placeholder={searchPlaceholder}
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
      />
      {selects.map((sel) => (
        <select
          key={sel.key}
          aria-label={sel.label}
          className="form-input"
          value={sel.value}
          onChange={(e) => sel.onChange(e.target.value)}
        >
          {sel.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ))}
      {sort && (
        <>
          <select
            aria-label="Sort by"
            className="form-input"
            value={sort.sortBy}
            onChange={(e) => sort.onChange(e.target.value, sort.sortOrder)}
          >
            {sort.options.map((option) => (
              <option key={option.sortBy} value={option.sortBy}>
                {option.label}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="secondary"
            aria-label={sort.sortOrder === 'asc' ? 'Sort descending' : 'Sort ascending'}
            onClick={() => sort.onChange(sort.sortBy, sort.sortOrder === 'asc' ? 'desc' : 'asc')}
          >
            {sort.sortOrder === 'asc' ? '↑' : '↓'}
          </Button>
        </>
      )}
      {showDateRange && (
        <>
          <input
            type="date"
            aria-label="From date"
            className="form-input"
            value={startDate}
            onChange={(e) => onStartDateChange?.(e.target.value)}
          />
          <input
            type="date"
            aria-label="To date"
            className="form-input"
            value={endDate}
            onChange={(e) => onEndDateChange?.(e.target.value)}
          />
        </>
      )}
      {onReset && (
        <Button type="button" variant="secondary" onClick={onReset}>
          Reset
        </Button>
      )}
    </div>
  );
};
