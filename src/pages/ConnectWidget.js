import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Container, Paper, Typography } from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import { connectWidget, getWidgetTokens, isWidgetToken, revokeAllWidgets } from '../firebase/widget';

export default function ConnectWidget() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  // The token is in the part after "#", which browsers never send to the web server.
  const location = useLocation();
  const token = location.hash.slice(1);
  const justSignedIn = location.state?.justSignedIn === true;
  const started = useRef(false);
  const [tokens, setTokens] = useState(null);
  const [connectedToken, setConnectedToken] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    getWidgetTokens(currentUser.uid)
      .then(setTokens)
      .catch(() => {
        setTokens([]);
        setMessage({ severity: 'error', text: 'Could not load your widgets. Check your connection and try again.' });
      });
  }, [currentUser]);

  const run = useCallback(async (work, done, nowConnected) => {
    setBusy(true);
    setMessage(null);
    try {
      await work();
      setConnectedToken(nowConnected);
      setMessage({ severity: 'success', text: done });
    } catch (error) {
      console.error('Widget connection error:', error);
      const denied = /permission/i.test(`${error.code} ${error.message}`);
      setMessage({
        severity: 'error',
        text: denied
          ? 'The database refused this. Publish the rules from WIDGET_SETUP.md in the Firebase console, then try again.'
          : 'That did not work. Check your connection and try again.',
      });
    }
    // Read back what is really connected, also after a failure half way.
    await getWidgetTokens(currentUser.uid).then(setTokens).catch(() => {});
    setBusy(false);
  }, [currentUser]);

  const connect = useCallback(
    () => run(() => connectWidget(currentUser.uid, token), 'Connected. Go back to your Home screen. If the widget still says Connect, tap ↻ on it.', token),
    [run, currentUser, token]
  );

  // The login page said what signing in would do, so there is nothing left to ask.
  // Someone who was signed in already has not seen that, and confirms with one tap.
  useEffect(() => {
    if (justSignedIn && isWidgetToken(token) && !started.current) {
      started.current = true;
      connect();
    }
  }, [justSignedIn, token, connect]);

  if (!tokens) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}><CircularProgress /></Box>;
  }

  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Paper sx={{ p: { xs: 2, sm: 4 }, borderRadius: 4 }}>
        <Typography variant="h5" gutterBottom>Phone widget</Typography>
        {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
        {isWidgetToken(token) && connectedToken !== token ? (
          <>
            <Typography sx={{ mb: 1 }}>Let the widget on your Home screen add expenses to {currentUser.email}?</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              It can add expenses and see your category names. It cannot see, change or delete your transactions. You can revoke it here at any time.
            </Typography>
            <Alert severity="warning" sx={{ mb: 2 }}>
              Only continue if you just tapped Log in in your own widget. If someone sent you this link, close this page.
            </Alert>
            <Button fullWidth size="large" variant="contained" disabled={busy}
              onClick={connect}>
              {busy ? 'Connecting...' : `Continue as ${currentUser.email}`}
            </Button>
          </>
        ) : (
          <Typography color="text.secondary">
            {tokens.length
              ? 'A widget is connected and can add expenses to your account.'
              : 'No widget is connected. Tap Log in in the widget on your Home screen to start.'}
          </Typography>
        )}
        {tokens.length > 0 && (
          <Button fullWidth color="error" sx={{ mt: 2 }} disabled={busy}
            onClick={() => run(() => revokeAllWidgets(currentUser.uid), 'Revoked. The widget can no longer add expenses.', null)}>
            {tokens.length > 1 ? `Revoke all ${tokens.length} widgets` : 'Revoke widget'}
          </Button>
        )}
        <Button fullWidth sx={{ mt: 1 }} onClick={() => navigate('/')}>Back to expenses</Button>
      </Paper>
    </Container>
  );
}
