import React, { useState } from 'react';
import { Alert, Button } from '@mui/material';
import { useAuth } from '../../contexts/AuthContext';
import { authMessage } from '../../utils/authErrors';
import AuthPage, { AuthLink, EmailField, SubmitButton, useAuthPage } from './AuthPage';

export default function ForgotPassword() {
  const { from, email: typed } = useAuthPage();
  const [email, setEmail] = useState(typed);
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { resetPassword } = useAuth();

  async function handleSubmit(e) {
    e.preventDefault();
    const address = email.trim();
    setError('');
    setLoading(true);
    try {
      await resetPassword(address);
      setSentTo(address);
    } catch (err) {
      setError(authMessage(err, 'Could not send the email. Please try again.'));
    }
    setLoading(false);
  }

  const back = <AuthLink to="/login" state={{ from, email: email.trim() }}>Back to sign in</AuthLink>;

  if (sentTo) {
    return (
      <AuthPage title="Check your email">
        {/* Firebase does not always tell whether the account exists, so this does not promise it */}
        <Alert severity="success" sx={{ mt: 1, overflowWrap: 'anywhere' }}>
          If {sentTo} has an account, a link to set a new password is on its way. It can take a few minutes. Look in the spam folder too.
        </Alert>
        <Button fullWidth sx={{ mt: 2 }} onClick={() => setSentTo('')}>Nothing came? Send it again</Button>
        {back}
      </AuthPage>
    );
  }

  return (
    <AuthPage title="Reset your password" intro="We will email you a link to set a new one" error={error}>
      <form onSubmit={handleSubmit}>
        <EmailField value={email} onChange={setEmail} autoFocus={!typed} />
        <SubmitButton disabled={loading}>{loading ? 'Sending...' : 'Send link'}</SubmitButton>
      </form>
      {back}
    </AuthPage>
  );
}
