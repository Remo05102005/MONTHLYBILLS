import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Paper, Typography } from '@mui/material';
import { updatePassword, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { auth } from '../../firebase/config';
import { authMessage, isWrongPassword } from '../../utils/authErrors';
import { PasswordField, SubmitButton } from './AuthPage';

export default function ChangePassword() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = auth.currentUser;
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
      await updatePassword(user, newPassword);
      setDone(true);
    } catch (err) {
      setError(isWrongPassword(err)
        ? 'The current password is not right.'
        : authMessage(err, 'The password was not changed. Please try again.'));
    }
    setLoading(false);
  };

  const toProfile = (label) => <Button fullWidth sx={{ mt: 1 }} onClick={() => navigate('/profile')}>{label}</Button>;

  return (
    <Paper sx={{ maxWidth: 440, mx: 'auto', px: { xs: 2.5, sm: 4 }, py: 3, borderRadius: 4 }}>
      <Typography component="h1" variant="h5" align="center">Change password</Typography>
      {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      {done ? (
        <>
          <Alert severity="success" sx={{ mt: 2 }}>Your password is changed.</Alert>
          {toProfile('Back to profile')}
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          <PasswordField id="currentPassword" label="Current password" value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" />
          <PasswordField id="newPassword" label="New password" value={newPassword} onChange={setNewPassword} autoComplete="new-password" helperText="At least 6 characters" />
          <SubmitButton disabled={loading}>{loading ? 'Saving...' : 'Save new password'}</SubmitButton>
          {toProfile('Cancel')}
        </form>
      )}
    </Paper>
  );
}
