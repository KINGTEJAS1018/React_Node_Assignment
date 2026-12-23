import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppDispatch } from '../app/hooks';
import { useLoginMutation } from '../features/auth/authApi';
import { setCredentials } from '../features/auth/authSlice';
import { ApiErrorResponse } from '../types/api.types';
import { validateEmail, validatePassword } from '../utils/validation';
import { FormField } from '../components/molecules/FormField';
import { PasswordField } from '../components/molecules/PasswordField';
import { Button } from '../components/atoms/Button';
import { AuthLayout } from '../components/organisms/AuthLayout';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const [login, { isLoading }] = useLoginMutation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const isFormValid = !validateEmail(email) && !validatePassword(password, 1);

  function validateAll(): boolean {
    const nextErrors = {
      email: validateEmail(email),
      password: validatePassword(password, 1),
    };
    setErrors(nextErrors);
    return !nextErrors.email && !nextErrors.password;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validateAll()) return;

    try {
      const result = await login({ email: email.trim(), password }).unwrap();
      dispatch(setCredentials(result));
      navigate('/');
    } catch (err) {
      const details = (err as { data?: ApiErrorResponse })?.data?.error?.details;
      if (details) {
        const fieldErrors: { email?: string; password?: string } = {};
        details.forEach((d) => {
          if (d.field === 'email') fieldErrors.email = d.message;
          if (d.field === 'password') fieldErrors.password = d.message;
        });
        setErrors((prev) => ({ ...prev, ...fieldErrors }));
      }
    }
  }

  return (
    <AuthLayout>
      <h1>Welcome back</h1>
      <p>Sign in to continue.</p>
      <form onSubmit={handleSubmit} noValidate>
        <FormField
          id="login-email"
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setErrors((prev) => ({ ...prev, email: validateEmail(email) }))}
          error={errors.email}
          placeholder="you@company.com"
        />
        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onBlur={() =>
            setErrors((prev) => ({ ...prev, password: validatePassword(password, 1) }))
          }
          error={errors.password}
          placeholder="Enter password"
        />
        <Button type="submit" disabled={isLoading || !isFormValid}>
          {isLoading ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>
      <p>
        New here? <Link to="/register">Create an account</Link>
      </p>
    </AuthLayout>
  );
};
