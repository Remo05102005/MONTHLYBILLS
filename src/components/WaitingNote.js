import React from 'react';
import { Alert } from '@mui/material';
import { auth } from '../firebase/config';
import { isAnyWaiting } from '../firebase/outbox';

export const WAITING_TEXT = 'No internet. Saved on this phone, and sent when the internet is back.';
export const KEEP_OPEN_TEXT = 'No internet yet. Keep the app open until this note goes away, so that your change is saved.';

const WaitingNote = ({ show }) => (show
  // Not kept when the phone's storage is full or switched off: then the page must stay open.
  ? <Alert severity="info" sx={{ mb: 2 }}>{isAnyWaiting(auth.currentUser?.uid) ? WAITING_TEXT : KEEP_OPEN_TEXT}</Alert>
  : null);

export default WaitingNote;
