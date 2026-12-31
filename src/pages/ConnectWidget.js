import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Box, Button, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { CheckRounded, PriorityHighRounded, WidgetsRounded } from '@mui/icons-material';
import Cover from '../components/Cover';
import { Phone } from '../components/Pictures';
import Loader from '../components/Loader';
import { androidAppVersion } from '../utils/androidApp';
import { useAuth } from '../contexts/AuthContext';
import { connectWidget, isWidgetConnected, isWidgetToken, withTimeLimit } from '../firebase/widget';

// Opens the Android app again, which then sees that it is connected.
const BACK_TO_APP = 'intent://connected#Intent;scheme=aadhayavyaya;package=com.remo.aadhayavyaya.widget;end';

const marks = {
  connecting: [WidgetsRounded, 'primary'],
  connected: [CheckRounded, 'success'],
  failed: [PriorityHighRounded, 'warning'],
};

const Mark = ({ step }) => {
  const [Icon, color] = marks[step];
  return (
    <Box
      aria-hidden
      sx={(theme) => ({
        position: 'relative', width: 72, height: 72, mx: 'auto', mb: 2, borderRadius: '50%', display: 'grid', placeItems: 'center',
        color: theme.palette[color][theme.palette.mode === 'dark' ? 'light' : 'main'],
        bgcolor: alpha(theme.palette[color].main, theme.palette.mode === 'dark' ? 0.22 : 0.12),
      })}
    >
      {step === 'connecting' ? <Loader size={72} /> : <Icon sx={{ fontSize: 36 }} />}
    </Box>
  );
};

const Text = (props) => <Typography color="text.secondary" sx={{ mt: 1 }} {...props} />;
const Main = (props) => <Button fullWidth size="large" variant="contained" sx={{ mt: 3, py: 1.25 }} {...props} />;
const Quiet = (props) => (
  <Button fullWidth sx={(theme) => ({ mt: 1, color: theme.palette.mode === 'dark' ? 'primary.light' : 'primary.main' })} {...props} />
);

function Connect({ token, fromApp, justSignedIn }) {
  const { currentUser, logout } = useAuth();
  const { uid, email } = currentUser;
  const navigate = useNavigate();
  const location = useLocation();
  const valid = isWidgetToken(token);
  const [step, setStep] = useState(() => (!valid ? 'nothing' : justSignedIn ? 'connecting' : 'loading'));
  const [refused, setRefused] = useState(false);
  const started = useRef(false);
  const attempt = useRef(0);

  const connect = useCallback(async () => {
    const mine = ++attempt.current;
    setStep('connecting');
    const work = connectWidget(uid, token);
    // Without internet this can still succeed long after the time limit: then say so.
    work.then(() => mine === attempt.current && setStep('connected')).catch(() => {});
    try {
      await withTimeLimit(work);
    } catch (error) {
      console.error('Widget connection error:', error);
      if (mine !== attempt.current) return;
      setRefused(/permission/i.test(`${error.code} ${error.message}`));
      setStep('failed');
    }
  }, [uid, token]);

  // The login page said what signing in would do, so there is nothing left to ask.
  // Someone who was signed in already has not seen that, and confirms with one tap.
  useEffect(() => {
    if (!valid || started.current) return;
    started.current = true;
    if (justSignedIn) {
      // Used once. The browser keeps it for this page, and coming back later must not connect
      // a widget again that was disconnected meanwhile.
      navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null });
      connect();
      return;
    }
    withTimeLimit(isWidgetConnected(uid, token), 8)
      .then((connected) => setStep(connected ? 'connected' : 'ask'))
      .catch(() => setStep('ask')); // connecting will tell what is wrong
  }, [valid, justSignedIn, connect, navigate, location, uid, token]);

  // Signing in there comes back here, and the login page says what it does.
  const switchAccount = () => logout().catch((error) => console.error('Error signing out:', error));
  const otherAccount = <Quiet onClick={switchAccount}>Use another account</Quiet>;
  const toExpenses = (label) => <Quiet onClick={() => navigate('/')}>{label}</Quiet>;

  if (step === 'loading') {
    return <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 280 }}><Loader aria-label="Loading" /></Box>;
  }

  const title = {
    ask: 'Connect your widget',
    connecting: 'Connecting...',
    connected: 'Connected',
    failed: 'Not connected yet',
    nothing: 'Connect your widget',
  }[step];

  return (
    <>
      {!['ask', 'nothing'].includes(step) && <Mark step={step} />}
      <Box role="status">
        <Typography variant="h5" component="h1">{title}</Typography>
        {step === 'connecting' && <Text>This takes a few seconds.</Text>}
        {step === 'connected' && (
          <Text>
            {fromApp
              ? 'Your widget is ready.'
              : 'Go back to your Home screen. If the widget still says Connect, tap ↻ on it.'}
          </Text>
        )}
        {step === 'failed' && (
          <Text>
            {refused
              ? 'This widget may belong to another account. Use that account, or disconnect the widget there first.'
              : 'There was no answer. Check your internet and try again.'}
          </Text>
        )}
        {step === 'nothing' && <Text>Tap Connect on the widget on your Home screen. It opens this page for you.</Text>}
      </Box>

      {step === 'ask' && (
        <>
          <Text>Expenses from your Home screen will be saved to</Text>
          <Typography sx={{ mt: 0.5, fontWeight: 600, overflowWrap: 'anywhere' }}>{email}</Typography>
          <Text variant="body2" sx={{ mt: 2 }}>
            The widget can add expenses and see your category names. It cannot see, change or delete your expenses.
          </Text>
          <Box
            role="note"
            sx={(theme) => ({
              mt: 2, p: 1.5, borderRadius: 3, textAlign: 'left',
              bgcolor: alpha(theme.palette.warning.main, theme.palette.mode === 'dark' ? 0.18 : 0.12),
            })}
          >
            <Typography variant="body2">
              <strong>Did someone send you this link? Close this page.</strong> Only connect if you just tapped Connect on your own widget.
            </Typography>
          </Box>
          <Main onClick={connect}>Connect</Main>
          {otherAccount}
        </>
      )}
      {step === 'connected' && (
        <>
          {fromApp && <Main href={BACK_TO_APP}>{androidAppVersion() ? 'Open my expenses' : 'Back to the widget app'}</Main>}
          {toExpenses('See my expenses')}
        </>
      )}
      {step === 'failed' && (
        <>
          <Main onClick={connect}>Try again</Main>
          {refused ? otherAccount : toExpenses('Not now')}
        </>
      )}
      {step === 'nothing' && <Main onClick={() => navigate('/widgets')}>See how it works</Main>}
    </>
  );
}

export default function ConnectWidget() {
  // The token is in the part after "#", which browsers never send to the web server.
  const { hash, search, state } = useLocation();
  const token = hash.slice(1);
  return (
    <Cover
      sx={{ maxWidth: 420, mx: 'auto', mt: { xs: 0, sm: 4 }, textAlign: 'center' }}
      cover={<Box sx={{ display: 'grid', justifyItems: 'center', pt: 2.5, pb: 1.5 }}><Phone size={84} /></Box>}
    >
      <Box sx={{ px: { xs: 2.5, sm: 4 }, pt: 2.5, pb: 4 }}>
      {/* Another link is another question: nothing may carry over from the last one. */}
      <Connect
        key={token}
        token={token}
        // The Android app says so in its address. Other widgets have no app to go back to.
        fromApp={new URLSearchParams(search).get('from') === 'app'}
        justSignedIn={state?.justSignedIn === true}
      />
      </Box>
    </Cover>
  );
}
