import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { authMessage } from '../../utils/authErrors';
import AuthPage, { AuthLink, EmailField, PasswordField, SubmitButton, useAuthPage } from './AuthPage';

export default function Signup() {
  const { from, email: typed, target, home } = useAuthPage();
  const [email, setEmail] = useState(typed);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { signup } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signup(email.trim(), password);
      // Coming from the phone widget: its page asks before it connects the new account.
      navigate(target, { replace: true });
    } catch (err) {
      setError(authMessage(err, 'Could not create the account. Please try again.'));
      setLoading(false);
    }
  }

  if (home && !loading) return home;

  return (
    <AuthPage title="Create your account" intro="An email and a password are all you need" error={error}>
      <form onSubmit={handleSubmit}>
        <EmailField value={email} onChange={setEmail} autoFocus={!typed} />
        {/* One field is enough: the eye shows what was typed */}
        <PasswordField
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          autoFocus={!!typed}
          helperText="At least 6 characters"
        />
        <SubmitButton disabled={loading}>{loading ? 'Creating...' : 'Create account'}</SubmitButton>
      </form>
      <AuthLink to="/login" state={{ from, email: email.trim() }}>Have an account? Sign in</AuthLink>
    </AuthPage>
  );
}
