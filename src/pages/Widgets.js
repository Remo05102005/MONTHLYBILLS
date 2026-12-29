import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, Paper, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useAuth } from '../contexts/AuthContext';
import { ANDROID_APP_URL } from '../constants/widget';
import { getWidgetTokens, revokeAllWidgets } from '../firebase/widget';
import WidgetPreview, { widgetSizes } from '../components/WidgetPreview';

const getDevice = () => {
  const agent = navigator.userAgent;
  if (/android/i.test(agent)) return 'android';
  // An iPad says that it is a Mac, but a Mac has no touch screen.
  if (/iphone|ipad|ipod/i.test(agent) || (/macintosh/i.test(agent) && navigator.maxTouchPoints > 1)) return 'apple';
  return 'computer';
};

const steps = [
  'Download the app and open the file to install it. If your phone asks, allow installs from your browser.',
  'Open the app and tap Connect.',
  'Tap "Add widget to Home screen".',
];

const Section = ({ id, title, children }) => (
  <Paper component="section" aria-labelledby={id} sx={{ p: { xs: 2, sm: 3 }, borderRadius: 4 }}>
    <Typography id={id} variant="h6" component="h2" sx={{ mb: 1, lineHeight: 1.3 }}>{title}</Typography>
    {children}
  </Paper>
);

// How much of a 4 by 4 Home screen the size takes.
const SizeMark = ({ columns, rows }) => (
  <Box component="svg" viewBox="0 0 22 22" aria-hidden sx={{ width: 22, height: 22, display: 'block' }}>
    {Array.from({ length: 16 }, (_, i) => {
      const column = i % 4;
      const row = Math.floor(i / 4);
      const on = column < columns && row < rows;
      return <rect key={i} x={column * 6} y={row * 6} width={4} height={4} rx={1} fill="currentColor" opacity={on ? 1 : 0.25} />;
    })}
  </Box>
);

function Sizes() {
  const [size, setSize] = useState('wide');
  const { name, columns, rows, about } = widgetSizes[size];
  return (
    <Box component="section" aria-labelledby="widget-sizes">
      <Typography id="widget-sizes" variant="h6" component="h2" sx={{ mb: 1, lineHeight: 1.3 }}>Choose a size</Typography>
      <ToggleButtonGroup
        exclusive
        fullWidth
        value={size}
        onChange={(event, next) => next && setSize(next)}
        aria-label="Widget size"
        sx={{ gap: 1, mb: 1.5 }}
      >
        {Object.entries(widgetSizes).map(([id, item]) => (
          <ToggleButton
            key={id}
            value={id}
            sx={(theme) => ({
              flexDirection: 'column',
              gap: 0.75,
              px: 0.5,
              py: 1.25,
              color: 'text.secondary',
              bgcolor: 'background.paper',
              textTransform: 'none',
              fontWeight: 600,
              lineHeight: 1.2,
              '&.MuiToggleButtonGroup-grouped': { m: 0, borderRadius: '14px', border: '1.5px solid', borderColor: 'divider' },
              '&.MuiToggleButtonGroup-grouped.Mui-selected': {
                color: theme.palette.mode === 'dark' ? 'primary.light' : 'primary.main',
                borderColor: 'currentColor',
                bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.2 : 0.1),
              },
            })}
          >
            <SizeMark columns={item.columns} rows={item.rows} />
            {item.name}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <WidgetPreview size={size} />
      <Box aria-live="polite" sx={{ mt: 1.5 }}>
        <Typography sx={{ fontWeight: 600 }}>{name}, {columns} × {rows}</Typography>
        <Typography variant="body2" color="text.secondary">{about}</Typography>
      </Box>
    </Box>
  );
}

function AddWidget() {
  const device = getDevice();
  if (!ANDROID_APP_URL) {
    return (
      <Section id="add-widget" title="Add widget">
        <Typography>The Android app with this widget is being prepared.</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {device === 'android' ? 'You cannot install it yet.' : 'The widget is for Android phones. You cannot install it yet.'}
        </Typography>
      </Section>
    );
  }
  return (
    <Section id="add-widget" title="Add widget">
      {device !== 'android' && (
        <Typography sx={{ mb: 2 }}>The widget is for Android phones. Open this page on your Android phone to add it.</Typography>
      )}
      <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.5 }}>
        {steps.map((step, i) => (
          <Box component="li" key={step} sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Box
              aria-hidden
              sx={{
                width: 28, height: 28, flex: 'none', borderRadius: '50%', display: 'grid', placeItems: 'center',
                bgcolor: 'primary.main', color: 'primary.contrastText', fontSize: '0.875rem', fontWeight: 700,
              }}
            >
              {i + 1}
            </Box>
            <Typography>{step}</Typography>
          </Box>
        ))}
      </Box>
      {/* An iPhone cannot install it. A computer can still open the address. */}
      {device !== 'apple' && (
        <Button fullWidth size="large" variant="contained" href={ANDROID_APP_URL} sx={{ mt: 2.5 }}>
          Download the widget app
        </Button>
      )}
    </Section>
  );
}

function ConnectedWidgets() {
  const { currentUser } = useAuth();
  const { uid } = currentUser;
  const [tokens, setTokens] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [askedCount, setAskedCount] = useState(1); // fixed while the dialog closes
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setLoadFailed(false);
    setTokens(null);
    try {
      const found = await getWidgetTokens(uid);
      if (mine === latest.current) setTokens(found);
    } catch (error) {
      console.error('Error loading widgets:', error);
      if (mine === latest.current) setLoadFailed(true);
    }
  }, [uid]);

  useEffect(() => {
    load();
    return () => { latest.current += 1; };
  }, [load]);

  const disconnect = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await revokeAllWidgets(uid);
      setTokens([]);
      setMessage({ severity: 'success', text: 'Disconnected. The widget can no longer add expenses.' });
    } catch (error) {
      console.error('Error disconnecting widgets:', error);
      setMessage({ severity: 'error', text: 'Could not disconnect. Check your internet and try again.' });
      // Some may be gone already, so show what is really left.
      await getWidgetTokens(uid).then(setTokens).catch(() => {});
    }
    setBusy(false);
    setAsking(false);
  };

  const count = tokens ? tokens.length : 0;
  const many = count > 1;

  return (
    <Section id="connected-widgets" title="Connected widgets">
      {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
      {loadFailed && (
        <Alert severity="error" action={<Button color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }} onClick={load}>Try again</Button>}>
          Could not load your widgets. Check your internet.
        </Alert>
      )}
      {!tokens && !loadFailed && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}>
          <CircularProgress size={22} aria-label="Loading your widgets" />
          <Typography color="text.secondary">Loading...</Typography>
        </Box>
      )}
      {tokens && count === 0 && (
        <>
          <Typography>No widget is connected.</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            To connect one, tap Connect on the widget.
          </Typography>
        </>
      )}
      {count > 0 && (
        <>
          <Typography>{many ? `${count} widgets are connected.` : '1 widget is connected.'}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
            {many ? 'They' : 'It'} can add expenses to your account, but cannot see, change or delete them.
          </Typography>
          <Button fullWidth variant="outlined" color="error" onClick={() => { setAskedCount(count); setAsking(true); }}>
            {many ? 'Disconnect all' : 'Disconnect'}
          </Button>
        </>
      )}
      <Dialog
        open={asking}
        onClose={() => !busy && setAsking(false)}
        aria-labelledby="disconnect-title"
        aria-describedby="disconnect-text"
        PaperProps={{ sx: { borderRadius: 4 } }}
      >
        <DialogTitle id="disconnect-title">{askedCount > 1 ? `Disconnect ${askedCount} widgets?` : 'Disconnect the widget?'}</DialogTitle>
        <DialogContent>
          <DialogContentText id="disconnect-text">
            {askedCount > 1 ? 'They' : 'It'} can no longer add expenses until you log in from the widget again. Your saved expenses stay.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" disabled={busy} onClick={() => setAsking(false)}>Cancel</Button>
          <Button variant="contained" color="error" disabled={busy} onClick={disconnect}>
            {busy ? 'Disconnecting...' : 'Yes, disconnect'}
          </Button>
        </DialogActions>
      </Dialog>
    </Section>
  );
}

export default function Widgets() {
  return (
    <Box sx={{ maxWidth: { xs: 480, md: 920 }, mx: 'auto' }}>
      <Typography variant="h5" component="h1">Widgets</Typography>
      <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>
        Add an expense from your Home screen, even with no internet. Pick a category, type the amount, tap Save.
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, gap: { xs: 3, md: 4 }, alignItems: 'start' }}>
        <Sizes />
        <Box sx={{ display: 'grid', gap: 2 }}>
          <AddWidget />
          <ConnectedWidgets />
        </Box>
      </Box>
    </Box>
  );
}
