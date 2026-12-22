export const VALIDATION_MESSAGES = {
  NAME_MIN: 'Name must be at least 2 characters',
  EMAIL_REQUIRED: 'Email is required',
  EMAIL_INVALID: 'Enter a valid email address',
  PASSWORD_REQUIRED: 'Password is required',
  PASSWORD_MIN: 'Password must be at least 6 characters',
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
