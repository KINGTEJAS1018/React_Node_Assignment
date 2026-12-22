import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppDispatch } from '../app/hooks';
import {
  useLazyCheckEmailQuery,
  useRegisterMutation,
} from '../features/auth/authApi';
import { setCredentials } from '../features/auth/authSlice';
import { ApiErrorResponse } from '../types/api.types';
import {
  validateConfirmPassword,
  validateEmail,
  validateName,
  validatePassword,
} from '../utils/validation';
import { FormField } from '../components/molecules/FormField';
import { PasswordField } from '../components/molecules/PasswordField';
import { Button } from '../components/atoms/Button';

export const RegisterPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emailAvailable, setEmailAvailable] = useState(true);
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

  const isFormValid =
    !validateName(name) &&
    !validateEmail(email) &&
    !validatePassword(password, 6) &&
    !validateConfirmPassword(password, confirmPassword) &&
    emailAvailable &&
    !isCheckingEmail;

  async function handleEmailBlur() {
    const syncError = validateEmail(email);
    if (syncError) {
      setErrors((prev) => ({ ...prev, email: syncError }));
      return;
    }
    try {
      const res = await triggerCheckEmail(email.trim()).unwrap();
      setEmailAvailable(res.available);
      setErrors((prev) => ({
        ...prev,
        email: res.available ? undefined : 'Email is already registered',
      }));
    } catch {
      setEmailAvailable(true);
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
      const details = (err as { data?: ApiErrorResponse })?.data?.error?.details;
      if (details) {
        const fieldErrors: {
          name?: string;
          email?: string;
          password?: string;
          confirmPassword?: string;
        } = {};
        details.forEach((d) => {
          if (d.field === 'name') fieldErrors.name = d.message;
          if (d.field === 'email') fieldErrors.email = d.message;
          if (d.field === 'password') fieldErrors.password = d.message;
        });
        setErrors((prev) => ({ ...prev, ...fieldErrors }));
      }
    }
  }

  return (
    <section className="card card-narrow">
      <h1>Register</h1>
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
            setEmail(e.target.value);
            setEmailAvailable(true);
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
        Already have an account? <Link to="/login">Login</Link>
      </p>
    </section>
  );
};
