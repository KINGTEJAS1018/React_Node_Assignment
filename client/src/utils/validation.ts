export const VALIDATION_MESSAGES = {
  NAME_MIN: 'Name must be at least 2 characters',
  EMAIL_REQUIRED: 'Email is required',
  EMAIL_INVALID: 'Enter a valid email address',
  PASSWORD_REQUIRED: 'Password is required',
  PASSWORD_MIN: 'Password must be at least 6 characters',
  CONFIRM_PASSWORD_REQUIRED: 'Please confirm your password',
  CONFIRM_PASSWORD_MISMATCH: 'Passwords do not match',
  START_DATE_REQUIRED: 'Start date is required',
  END_DATE_REQUIRED: 'End date is required',
  END_BEFORE_START: 'End date cannot be before start date',
  EXPENSE_DATE_REQUIRED: 'Expense date is required',
  CATEGORY_REQUIRED: 'Category is required',
  AMOUNT_POSITIVE: 'Amount must be greater than 0',
  REASON_MIN: 'Reason must be at least 3 characters',
  MANAGER_REQUIRED: 'Please select a manager',
  DELEGATE_REQUIRED: 'Please select a delegate user',
  COMMENT_REQUIRED: 'Comment is required',
} as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateName(value: string): string | undefined {
  if (value.trim().length < 2) return VALIDATION_MESSAGES.NAME_MIN;
  return undefined;
}

export function validateEmail(value: string): string | undefined {
  if (!value.trim()) return VALIDATION_MESSAGES.EMAIL_REQUIRED;
  if (!EMAIL_PATTERN.test(value.trim())) return VALIDATION_MESSAGES.EMAIL_INVALID;
  return undefined;
}

export function validatePassword(value: string, minLength = 1): string | undefined {
  if (!value) return VALIDATION_MESSAGES.PASSWORD_REQUIRED;
  if (value.length < minLength) return VALIDATION_MESSAGES.PASSWORD_MIN;
  return undefined;
}

export function validateConfirmPassword(
  password: string,
  confirmPassword: string
): string | undefined {
  if (!confirmPassword) return VALIDATION_MESSAGES.CONFIRM_PASSWORD_REQUIRED;
  if (password !== confirmPassword) return VALIDATION_MESSAGES.CONFIRM_PASSWORD_MISMATCH;
  return undefined;
}

export function validateReason(value: string): string | undefined {
  if (value.trim().length < 3) return VALIDATION_MESSAGES.REASON_MIN;
  return undefined;
}
