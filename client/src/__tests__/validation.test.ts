import {
  VALIDATION_MESSAGES as M,
  validateName,
  validateEmail,
  validatePassword,
  validateConfirmPassword,
  validateReason,
} from '../utils/validation';

describe('validation utils', () => {
  it('validateName', () => {
    expect(validateName(' a ')).toBe(M.NAME_MIN);
    expect(validateName('Al')).toBeUndefined();
  });

  it('validateEmail', () => {
    expect(validateEmail('  ')).toBe(M.EMAIL_REQUIRED);
    expect(validateEmail('nope')).toBe(M.EMAIL_INVALID);
    expect(validateEmail(' a@b.co ')).toBeUndefined();
  });

  it('validatePassword honours minLength', () => {
    expect(validatePassword('')).toBe(M.PASSWORD_REQUIRED);
    expect(validatePassword('x')).toBeUndefined();
    expect(validatePassword('abc', 6)).toBe(M.PASSWORD_MIN);
    expect(validatePassword('abcdef', 6)).toBeUndefined();
  });

  it('validateConfirmPassword', () => {
    expect(validateConfirmPassword('a', '')).toBe(M.CONFIRM_PASSWORD_REQUIRED);
    expect(validateConfirmPassword('a', 'b')).toBe(M.CONFIRM_PASSWORD_MISMATCH);
    expect(validateConfirmPassword('a', 'a')).toBeUndefined();
  });

  it('validateReason', () => {
    expect(validateReason(' ab ')).toBe(M.REASON_MIN);
    expect(validateReason('abc')).toBeUndefined();
  });
});
