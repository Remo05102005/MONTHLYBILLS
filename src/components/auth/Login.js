import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert } from '@mui/material';
import { useAuth } from '../../contexts/AuthContext';
import { isWidgetToken } from '../../firebase/widget';
import { authMessage, isWrongPassword } from '../../utils/authErrors';
import AuthPage, { AuthLink, EmailField, PasswordField, SubmitButton, useAuthPage } from './AuthPage';

export default function Login() {
  const { from, email: typed, target, home } = useAuthPage();
  const [email, setEmail] = useState(typed);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const forWidget = from?.pathname === '/connect-widget' && isWidgetToken(from.hash?.slice(1));

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email.trim(), password);
      // Coming from the phone widget: its page then connects it by itself.
      navigate(target, { replace: true, state: forWidget ? { justSignedIn: true } : null });
    } catch (err) {
      setError(isWrongPassword(err)
        ? 'The email or password is not right. Check both, or reset your password.'
        : authMessage(err, 'Could not sign in. Please try again.'));
      setLoading(false);
    }
  }

  // Not while signing in: handleSubmit leads on then, and tells the widget page about it.
  if (home && !loading) return home;

  const state = { from, email: email.trim() };
  return (
    <AuthPage title="Sign In" intro={!forWidget && 'Keep track of your daily expenses'} error={error}>
      {forWidget && (
        <Alert severity="info" sx={{ mt: 1 }}>
          Signing in lets the widget on your Home screen add expenses to your account. If you did not just tap Connect in your own widget, close this page.
        </Alert>
      )}
      <form onSubmit={handleSubmit}>
        <EmailField value={email} onChange={setEmail} autoFocus={!typed} />
        <PasswordField value={password} onChange={setPassword} autoComplete="current-password" autoFocus={!!typed} />
        <SubmitButton disabled={loading}>{loading ? 'Signing in...' : 'Sign In'}</SubmitButton>
      </form>
      <AuthLink to="/forgot-password" state={state}>Forgot password?</AuthLink>
      <AuthLink to="/signup" state={state}>New here? Create an account</AuthLink>
    </AuthPage>
  );
}
