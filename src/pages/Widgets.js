import React, { useCallback, useEffect, useRef, useState } from 'react';
import { format, isValid } from 'date-fns';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, Paper, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import Heading from '../components/Heading';
import { headRule, titleMark } from '../khata';
import Loader from '../components/Loader';
import { useAuth } from '../contexts/AuthContext';
import { ANDROID_APP_URL, ANDROID_VERSION_URL } from '../constants/widget';
import { androidAppVersion } from '../utils/androidApp';
import { getWidgets, revokeAllWidgets, revokeWidget, withTimeLimit } from '../firebase/widget';
import useOnReturn from '../hooks/useOnReturn';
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
  'Open the app and sign in. Everything from this website is in it.',
  'In the app, open your profile, tap Phone Widget and then "Add widget to Home screen". Then tap Connect on the widget.',
];

const Section = ({ id, title, children }) => (
  <Paper component="section" aria-labelledby={id} sx={{ overflow: 'hidden' }}>
    <Typography id={id} variant="h6" component="h2" sx={{ px: 2, py: 1.25, lineHeight: 1.3, ...headRule, '&::before': titleMark }}>{title}</Typography>
    <Box sx={{ p: 2 }}>{children}</Box>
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

// The version of the app that is offered here, such as "1.1". Empty while it is not known.
const useAppVersion = () => {
  const [version, setVersion] = useState('');
  useEffect(() => {
    let open = true;
    if (ANDROID_APP_URL) {
      // The site answers with its own page when the file is missing: that is no JSON, so it ends in the catch.
      fetch(ANDROID_VERSION_URL, { cache: 'no-cache' })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          const name = String(data?.versionName ?? '');
          if (open && /^\d[\w.-]{0,15}$/.test(name)) setVersion(name);
        })
        .catch(() => {});
    }
    return () => { open = false; };
  }, []);
  return version;
};

// In the Android app itself there is nothing to download. It takes these addresses itself (core/Link.kt).
function InTheApp({ version }) {
  return (
    <Section id="add-widget" title="Add widget">
      <Typography>Put the widget on your Home screen, then tap Connect on it.</Typography>
      <Button fullWidth size="large" variant="contained" href="aadhayavyaya://add-widget" sx={{ mt: 2 }}>
        Add widget to Home screen
      </Button>
      <Button fullWidth size="large" variant="outlined" href="aadhayavyaya://widget" sx={{ mt: 1.5 }}>
        Widget settings
      </Button>
      <Button fullWidth size="large" href="aadhayavyaya://update" sx={{ mt: 1.5 }}>
        Check for app updates
      </Button>
      <Typography variant="body2" color="text.secondary" align="center" sx={{ mt: 1 }}>Version {version}</Typography>
    </Section>
  );
}

function AddWidget() {
  const device = getDevice();
  const version = useAppVersion();
  const inApp = androidAppVersion();
  if (inApp) return <InTheApp version={inApp} />;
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
        <>
          <Button fullWidth size="large" variant="contained" href={ANDROID_APP_URL} sx={{ mt: 2.5 }}>
            Download the Android app
          </Button>
          {version && (
            <Typography variant="body2" color="text.secondary" align="center" sx={{ mt: 1 }}>Version {version}</Typography>
          )}
          <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
            <Typography component="h3" sx={{ fontWeight: 600, mb: 0.5 }}>Have an older version?</Typography>
            <Typography variant="body2" color="text.secondary">
              From version 1.2 on, the app updates itself. For an older one, download the app and open the file to
              install it over the old one.
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              If Android refuses, first check in the old app that nothing is waiting to be sent. Then uninstall it,
              install the new one and tap Connect again.
            </Typography>
          </Box>
        </>
      )}
    </Section>
  );
}

const connectedOn = (connectedAt) => {
  const date = new Date(connectedAt);
  if (typeof connectedAt !== 'string' || !isValid(date)) return { day: 'Widget', time: 'Date not known' };
  return { day: format(date, 'd MMM yyyy'), time: `Connected at ${format(date, 'h:mm a')}` };
};

function ConnectedWidgets() {
  const { currentUser } = useAuth();
  const { uid } = currentUser;
  const [widgets, setWidgets] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [asked, setAsked] = useState([]); // the widgets to disconnect; stays while the dialog closes
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const latest = useRef(0);

  // What is on the screen stays until there is something newer.
  const load = useCallback(async () => {
    const mine = ++latest.current;
    setLoadFailed(false);
    try {
      const found = await withTimeLimit(getWidgets(uid));
      if (mine === latest.current) setWidgets(found);
    } catch (error) {
      console.error('Error loading widgets:', error);
      if (mine === latest.current) setLoadFailed(true);
    }
  }, [uid]);

  useEffect(() => {
    load();
    return () => { latest.current += 1; };
  }, [load]);

  useOnReturn(load); // it may have been connected meanwhile

  const ask = (some) => { setAsked(some); setAsking(true); };

  const disconnect = async () => {
    setBusy(true);
    setMessage(null);
    const all = asked.length > 1;
    const work = all ? revokeAllWidgets(uid) : revokeWidget(uid, asked[0].token);
    try {
      await withTimeLimit(work);
      latest.current += 1; // a load that is still open may hold the old list
      setWidgets((list) => (all ? [] : list.filter(({ token }) => token !== asked[0].token)));
      setMessage({
        severity: 'success',
        text: asked.length > 1
          ? 'Disconnected. These widgets can no longer add expenses.'
          : 'Disconnected. This widget can no longer add expenses.',
      });
    } catch (error) {
      console.error('Error disconnecting widgets:', error);
      setMessage({ severity: 'error', text: 'Could not disconnect. Check your internet and try again.' });
      // Some may be gone already, or go later when the internet is back, so show what is really left.
      load();
      work.then(() => load()).catch(() => {});
    }
    setBusy(false);
    setAsking(false);
  };

  const count = widgets ? widgets.length : 0;
  const many = asked.length > 1;

  return (
    <Section id="connected-widgets" title="Connected widgets">
      <Box role="status">
        {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
      </Box>
      {loadFailed && !widgets && (
        <Alert severity="error" action={<Button color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }} onClick={load}>Try again</Button>}>
          Could not load your widgets. Check your internet.
        </Alert>
      )}
      {!widgets && !loadFailed && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}>
          <Loader size={22} aria-label="Loading your widgets" />
          <Typography color="text.secondary">Loading...</Typography>
        </Box>
      )}
      {widgets && count === 0 && (
        <>
          <Typography>No widget is connected.</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            To connect one, tap Connect on the widget.
          </Typography>
        </>
      )}
      {count > 0 && (
        <>
          <Typography variant="body2" color="text.secondary">
            {count > 1 ? 'They' : 'It'} can add expenses to your account, but cannot see, change or delete them.
          </Typography>
          <Box component="ul" sx={{ listStyle: 'none', m: 0, mt: 1, p: 0 }}>
            {widgets.map((widget, i) => {
              const { day, time } = connectedOn(widget.connectedAt);
              return (
                <Box
                  component="li"
                  key={widget.token}
                  sx={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, py: 1.25,
                    borderTop: i ? '1px solid' : 0, borderColor: 'divider',
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 600, lineHeight: 1.35 }}>{day}</Typography>
                    <Typography variant="body2" color="text.secondary">{time}</Typography>
                  </Box>
                  <Button
                    color="error"
                    aria-label={`Disconnect the widget: ${day}, ${time}`}
                    onClick={() => ask([widget])}
                    sx={{ flex: 'none', minHeight: 44 }}
                  >
                    Disconnect
                  </Button>
                </Box>
              );
            })}
          </Box>
          {count > 1 && (
            <Button fullWidth variant="outlined" color="error" sx={{ mt: 1 }} onClick={() => ask(widgets)}>
              Disconnect all
            </Button>
          )}
        </>
      )}
      <Dialog
        open={asking}
        onClose={() => !busy && setAsking(false)}
        aria-labelledby="disconnect-title"
        aria-describedby="disconnect-text"
        PaperProps={{ sx: { borderRadius: 4 } }}
      >
        <DialogTitle id="disconnect-title">{many ? `Disconnect ${asked.length} widgets?` : 'Disconnect this widget?'}</DialogTitle>
        <DialogContent>
          <DialogContentText id="disconnect-text">
            {many ? 'They' : 'It'} can no longer add expenses until you tap Connect on {many ? 'them' : 'it'} again. Your saved expenses stay.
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
      <Heading component="h1" sx={{ mb: 0 }}>Widgets</Heading>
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
