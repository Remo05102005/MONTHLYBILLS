import React, { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItem, ListItemText, Typography } from '@mui/material';
import { format } from 'date-fns';
import Loader from './Loader';
import { getTrash, restoreFromTrash } from '../firebase/trash';
import { withTimeLimit } from '../utils/withTimeLimit';

const SHOWN = 50;

const day = (date) => {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? '' : format(parsed, 'd MMM yyyy');
};

const titleOf = ({ from, data }) => {
  if (from.startsWith('transactions/')) {
    if (data.type === 'note') return `Note · ${data.description || ''}`;
    return `₹${Number(data.amount || 0).toLocaleString('en-IN')} · ${data.subCategory || data.category || 'Transaction'}`;
  }
  if (from.startsWith('todos/')) return data.title || 'To-do';
  if (from.startsWith('notes/')) return `Overall note · ${data.text || ''}`;
  if (from.startsWith('weights/')) return `Weight ${data.weight} kg`;
  return 'Body measurements';
};

const RecentlyDeleted = ({ uid, open, onClose }) => {
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    let current = true;
    setItems(null);
    setError('');
    withTimeLimit(getTrash(uid))
      .then((list) => { if (current) setItems(list); })
      .catch(() => { if (current) setError('Could not load. Check your internet and try again.'); });
    return () => { current = false; };
  }, [open, uid]);

  const restore = async (id) => {
    setBusy(id);
    setError('');
    try {
      await withTimeLimit(restoreFromTrash(uid, id));
      setItems((list) => list.filter((item) => item.id !== id));
    } catch (e) {
      console.error('Error restoring:', e);
      setError('Not put back. Check your internet and try again.');
    }
    setBusy(null);
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Recently deleted</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        {!items && !error && <Loader size={28} aria-label="Loading" />}
        {items && items.length === 0 && <Typography color="text.secondary">Nothing here. What you delete can be put back from here.</Typography>}
        <List disablePadding>
          {(items || []).slice(0, SHOWN).map((item) => (
            <ListItem
              key={item.id}
              disableGutters
              secondaryAction={<Button size="small" disabled={busy !== null} onClick={() => restore(item.id)}>Restore</Button>}
              sx={{ pr: 10 }}
            >
              <ListItemText
                primary={titleOf(item)}
                secondary={[day(item.data.date || item.data.dueDate), `deleted ${day(item.deletedAt)}`].filter(Boolean).join(' · ')}
                primaryTypographyProps={{ noWrap: true }}
              />
            </ListItem>
          ))}
        </List>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
};

export default RecentlyDeleted;
