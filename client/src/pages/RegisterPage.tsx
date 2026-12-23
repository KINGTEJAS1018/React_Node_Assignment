import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppDispatch } from '../app/hooks';
import {
  useLazyCheckEmailQuery,
  useRegisterMutation,
} from '../features/auth/authApi';
import { setCredentials } from '../features/auth/authSlice';
import {
  validateConfirmPassword,
  validateEmail,
  validateName,
  validatePassword,
  mapServerFieldErrors,
} from '../utils/validation';
import { FormField } from '../components/molecules/FormField';
import { PasswordField } from '../components/molecules/PasswordField';
import { Button } from '../components/atoms/Button';
import { AuthLayout } from '../components/organisms/AuthLayout';
import { PasswordStrength } from '../components/molecules/PasswordStrength';

export const RegisterPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emailAvailable, setEmailAvailable] = useState(true);
  const emailRef = useRef(email);
  const emailCheckId = useRef(0);
  const activeEmailCheck = useRef<{ abort?: () => void } | null>(null);
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  const [register, { isLoading }] = useRegisterMutation();
  const [triggerCheckEmail, { isFetching: isCheckingEmail }] =
    useLazyCheckEmailQuery();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  useEffect(() => () => {
    emailCheckId.current += 1;
    activeEmailCheck.current?.abort?.();
    activeEmailCheck.current = null;
  }, []);

  const isFormValid =
    !validateName(name) &&
    !validateEmail(email) &&
    !validatePassword(password, 6) &&
    !validateConfirmPassword(password, confirmPassword) &&
    emailAvailable &&
    !isCheckingEmail;

  async function handleEmailBlur() {
    const checkedEmail = emailRef.current.trim();
    const syncError = validateEmail(checkedEmail);
    if (syncError) {
      setErrors((prev) => ({ ...prev, email: syncError }));
      return;
    }

    activeEmailCheck.current?.abort?.();
    const requestId = ++emailCheckId.current;
    const request = triggerCheckEmail(checkedEmail);
    activeEmailCheck.current = { abort: request.abort };
    try {
      const res = await request.unwrap();
      if (
        requestId !== emailCheckId.current ||
        emailRef.current.trim() !== checkedEmail
      ) return;
      setEmailAvailable(res.available);
      setErrors((prev) => ({
        ...prev,
        email: res.available ? undefined : 'Email is already registered',
      }));
    } catch {
      if (
        requestId === emailCheckId.current &&
        emailRef.current.trim() === checkedEmail
      ) setEmailAvailable(true);
    } finally {
      if (requestId === emailCheckId.current) activeEmailCheck.current = null;
    }
  }

  function validateAll(): boolean {
    const nextErrors = {
      name: validateName(name),
      email: validateEmail(email),
      password: validatePassword(password, 6),
      confirmPassword: validateConfirmPassword(password, confirmPassword),
    };
    setErrors(nextErrors);
    return (
      !nextErrors.name &&
      !nextErrors.email &&
      !nextErrors.password &&
      !nextErrors.confirmPassword
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validateAll() || !emailAvailable) return;

    try {
      const result = await register({
        name: name.trim(),
        email: email.trim(),
        password,
      }).unwrap();
      dispatch(setCredentials(result));
      navigate('/');
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        ...mapServerFieldErrors(err, ['name', 'email', 'password'] as const),
      }));
    }
  }

  return (
    <AuthLayout>
      <h1>Create your account</h1>
      <p>New accounts start as Employees. An Admin assigns your manager and role.</p>
      <form onSubmit={handleSubmit} noValidate>
        <FormField
          id="register-name"
          label="Full Name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => setErrors((prev) => ({ ...prev, name: validateName(name) }))}
          error={errors.name}
          placeholder="Jane Doe"
        />
        <FormField
          id="register-email"
          label="Email"
          type="email"
          value={email}
          onChange={(e) => {
            const nextEmail = e.target.value;
            emailRef.current = nextEmail;
            emailCheckId.current += 1;
            activeEmailCheck.current?.abort?.();
            activeEmailCheck.current = null;
            setEmail(nextEmail);
            setEmailAvailable(true);
            setErrors((prev) => ({ ...prev, email: undefined }));
          }}
          onBlur={handleEmailBlur}
          error={errors.email}
          placeholder="you@company.com"
        />
        {isCheckingEmail && (
          <div className="page-meta" role="status">
            Checking email availability...
          </div>
        )}
        <PasswordField
          id="register-password"
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onBlur={() =>
            setErrors((prev) => ({
              ...prev,
              password: validatePassword(password, 6),
              confirmPassword: confirmPassword
                ? validateConfirmPassword(password, confirmPassword)
                : prev.confirmPassword,
            }))
          }
          error={errors.password}
          placeholder="At least 6 characters"
        />
        <PasswordStrength password={password} />
        <PasswordField
          id="register-confirm-password"
          label="Confirm Password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          onBlur={() =>
            setErrors((prev) => ({
              ...prev,
              confirmPassword: validateConfirmPassword(password, confirmPassword),
            }))
          }
          error={errors.confirmPassword}
          placeholder="Re-enter password"
        />
        <Button type="submit" disabled={isLoading || !isFormValid}>
          {isLoading ? 'Creating account...' : 'Create Account'}
        </Button>
      </form>
      <p>
        Already registered? <Link to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
};
