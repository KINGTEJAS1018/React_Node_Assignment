import { CreateRequestPayload } from '../types/request.types';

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
  LEAVE_TYPE_REQUIRED: 'Please select a leave type',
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

export function mapServerFieldErrors<TField extends string>(
  error: unknown,
  fields: readonly TField[]
): Partial<Record<TField, string>> {
  const details = (error as {
    data?: { error?: { details?: unknown } };
  } | null)?.data?.error?.details;
  if (!Array.isArray(details)) return {};

  const allowedFields = new Set<string>(fields);
  const fieldErrors: Partial<Record<TField, string>> = {};
  for (const detail of details) {
    if (
      detail &&
      typeof detail === 'object' &&
      'field' in detail &&
      'message' in detail &&
      typeof detail.field === 'string' &&
      typeof detail.message === 'string' &&
      allowedFields.has(detail.field)
    ) {
      fieldErrors[detail.field as TField] = detail.message;
    }
  }
  return fieldErrors;
}

export type RequestFormField =
  | 'leaveType'
  | 'startDate'
  | 'endDate'
  | 'expenseDate'
  | 'category'
  | 'amount'
  | 'reason';

export function validateRequestFields(
  payload: CreateRequestPayload
): Partial<Record<RequestFormField, string>> {
  const errors: Partial<Record<RequestFormField, string>> = {};
  if (payload.type === 'Leave') {
    if (!payload.leaveType) errors.leaveType = VALIDATION_MESSAGES.LEAVE_TYPE_REQUIRED;
  }
  if (payload.type === 'Leave' || payload.type === 'Work From Home') {
    if (!payload.startDate) errors.startDate = VALIDATION_MESSAGES.START_DATE_REQUIRED;
    if (!payload.endDate) errors.endDate = VALIDATION_MESSAGES.END_DATE_REQUIRED;
    if (payload.startDate && payload.endDate && payload.endDate < payload.startDate) {
      errors.endDate = VALIDATION_MESSAGES.END_BEFORE_START;
    }
  }
  if (payload.type === 'Expense Claim') {
    if (!payload.expenseDate) errors.expenseDate = VALIDATION_MESSAGES.EXPENSE_DATE_REQUIRED;
    if ((payload.category || '').trim().length < 2) {
      errors.category = VALIDATION_MESSAGES.CATEGORY_REQUIRED;
    }
    if (payload.amount === undefined || !Number.isFinite(payload.amount) || payload.amount <= 0) {
      errors.amount = VALIDATION_MESSAGES.AMOUNT_POSITIVE;
    }
  }
  const reasonError = validateReason(payload.reason);
  if (reasonError) errors.reason = reasonError;
  return errors;
}
