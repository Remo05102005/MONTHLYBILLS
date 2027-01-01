import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Paper, Typography } from '@mui/material';
import { format, formatDistanceToNow } from 'date-fns';
import { acceptLoss, putLostBack } from '../firebase/backup';
import { setBackupInfo } from '../firebase/standby';
import { useBackupInfo } from '../hooks/useBackup';

const at = (time) => format(time, 'd MMM, h:mm a');
const entriesOf = (count) => `${count.toLocaleString('en-IN')} ${count === 1 ? 'entry' : 'entries'}`;

/** In the profile: whether the backup works, and when the app uses it or has used it. */
export default function BackupStatus({ uid }) {
  const info = useBackupInfo(uid);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isSure, setSure] = useState(false);

  // Seen now, so the mark on the picture at the top goes away. While the app is on the backup it stays.
  useEffect(() => { if (info.isNew) setBackupInfo(uid, { isNew: false }); }, [info.isNew, uid]);

  const run = async (work) => {
    setBusy(true);
    setFailed(false);
    try { await work(uid); } catch { setFailed(true); }
    setBusy(false);
    setSure(false);
  };

  const { on, reason, since, past, at: copiedAt, entries = 0, lost = 0 } = info;
  return (
    <Paper component="section" aria-label="Backup" sx={{ p: { xs: 2, sm: 3 }, mb: 2 }}>
      <Typography sx={{ fontWeight: 600, lineHeight: 1.3 }}>Backup</Typography>
      <Typography variant="body2" color="text.secondary">
        {copiedAt
          ? `On. ${entriesOf(entries)} kept on a second server, last copied ${formatDistanceToNow(copiedAt, { addSuffix: true })}.`
          : 'The first copy is made by itself when the app is open with internet.'}
      </Typography>
      {on && reason !== 'damaged' && (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          The main database has not answered since {at(since)}, so the app uses the backup. You can go on as always. What you save is kept, and goes to the main database when it is back.
        </Alert>
      )}
      {on && reason === 'damaged' && (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          {entriesOf(lost)} {lost === 1 ? 'is' : 'are'} missing in the main database, so the app uses the backup, which has {lost === 1 ? 'it' : 'them'}. Nothing is lost.
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
            {isSure ? (
              <>
                <Button variant="contained" color="error" disabled={busy} onClick={() => run(acceptLoss)}>Yes, leave them out</Button>
                <Button disabled={busy} onClick={() => setSure(false)}>Back</Button>
              </>
            ) : (
              <>
                <Button variant="contained" disabled={busy} onClick={() => run(putLostBack)}>{busy ? 'Working...' : 'Put them back'}</Button>
                <Button disabled={busy} onClick={() => setSure(true)}>They were deleted on purpose</Button>
              </>
            )}
          </Box>
        </Alert>
      )}
      {failed && <Alert severity="error" sx={{ mt: 1.5 }}>That did not work. Nothing was changed. Check your internet and try again.</Alert>}
      {!on && past && (
        <Alert severity="success" sx={{ mt: 1.5 }}>
          The main database works again. The app used the backup from {at(past.since)} to {at(past.until)}{past.reason === 'damaged' ? '.' : ', and what you saved then was sent to the main database.'}
        </Alert>
      )}
    </Paper>
  );
}
