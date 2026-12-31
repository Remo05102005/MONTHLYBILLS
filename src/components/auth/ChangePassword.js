import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Typography } from '@mui/material';
import { updatePassword, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { auth } from '../../firebase/config';
import { authMessage, isWrongPassword } from '../../utils/authErrors';
import { foil } from '../../khata';
import Cover from '../Cover';
import { Lock } from '../Pictures';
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
    <Cover sx={{ maxWidth: 440, mx: 'auto' }} cover={(
      <Box sx={{ display: 'grid', justifyItems: 'center', gap: 0.5, pt: 2.75, pb: 2 }}>
        <Lock size={56} />
        <Typography component="h1" variant="h5" sx={foil}>Change password</Typography>
      </Box>
    )}
    >
      <Box sx={{ px: { xs: 2.5, sm: 4 }, pt: 1, pb: 3 }}>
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
      </Box>
    </Cover>
  );
}
