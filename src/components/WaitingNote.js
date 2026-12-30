import React from 'react';
import { Alert } from '@mui/material';

const WaitingNote = ({ show }) => (show
  ? <Alert severity="warning" sx={{ mb: 2 }}>No internet yet. Keep the app open until this note goes away, so that your change is saved.</Alert>
  : null);

export default WaitingNote;
