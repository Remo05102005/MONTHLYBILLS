import React, { useState } from 'react';
import { Alert, Box, Button } from '@mui/material';
import { fetchErrors } from '../utils/appErrors';

const line = (e) => `${e.at} ${e.page} ${e.kind}: ${e.what} (${e.count}x, ${e.browser}, ${e.app}) ${e.where}`;

/** For the admin: what stopped working for anyone, as text to copy to whoever fixes it. */
export default function AppErrors({ currentUser, databaseUrl }) {
  const [text, setText] = useState(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  const show = async () => {
    setLoading(true);
    setFailed(false);
    try {
      setText((await fetchErrors(currentUser, databaseUrl)).slice(0, 50).map(line).join('\n\n'));
    } catch (error) {
      setFailed(true);
    }
    setLoading(false);
  };

  return (
    <Box sx={{ mt: 2 }}>
      <Button variant="outlined" fullWidth onClick={show} disabled={loading} sx={{ borderRadius: 2, fontWeight: 600 }}>
        {loading ? 'Loading...' : 'Show app errors'}
      </Button>
      {failed && <Alert severity="error" sx={{ mt: 2 }}>The app errors could not be loaded. Check your internet and try again.</Alert>}
      {text === '' && <Alert severity="success" sx={{ mt: 2 }}>No errors were recorded.</Alert>}
      {text && (
        <Box component="pre" aria-label="App errors" sx={{ mt: 2, mb: 0, p: 1.5, maxHeight: 300, overflow: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 12, userSelect: 'all', bgcolor: 'action.hover', borderRadius: 2 }}>
          {text}
        </Box>
      )}
    </Box>
  );
}
