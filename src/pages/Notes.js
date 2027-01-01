import React, { useState } from 'react';
import { Alert, Box, Button, ButtonBase, Card, InputAdornment, Skeleton, Snackbar, TextField, Typography } from '@mui/material';
import { Add as AddIcon, Search as SearchIcon } from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { addNoteToDB, deleteNoteFromDB, undoNoteDelete, updateNoteInDB } from '../firebase/notes';
import { findNotes, noteDay, noteParts } from '../core/notes';
import useNotes from '../hooks/useNotes';
import useSaving from '../hooks/useSaving';
import { ON_CLOTH, fibres, page } from '../khata';
import Cover from '../components/Cover';
import Empty from '../components/Empty';
import NoteDialog from '../components/NoteDialog';
import WaitingNote from '../components/WaitingNote';

const PAGE = 30;
const SEARCH_FROM = 6; // fewer are seen at a glance

const Note = ({ note, onOpen }) => {
  const { title, rest } = noteParts(note.text);
  return (
    <Box component="li" sx={{ mb: 1.75 }}>
      <ButtonBase onClick={onOpen} sx={{ ...page, backgroundImage: fibres, backgroundPosition: '0 0', backgroundRepeat: 'repeat', display: 'block', width: '100%', textAlign: 'left', px: 2, py: 1.5, overflowWrap: 'anywhere' }}>
        <Typography component="span" sx={{ display: 'block', fontWeight: 700, lineHeight: 1.35 }}>{title}</Typography>
        {rest && <Typography component="span" sx={{ mt: 0.5, whiteSpace: 'pre-wrap', display: '-webkit-box', WebkitLineClamp: 6, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{rest}</Typography>}
        <Typography component="span" variant="body2" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>{noteDay(note)}</Typography>
      </ButtonBase>
    </Box>
  );
};

/** Notes that belong to no day. Those of a day are written with the + button and stand on Home. */
const Notes = () => {
  const { currentUser: { uid } } = useAuth();
  const notes = useNotes(uid);
  const { save, waiting } = useSaving();
  const [editing, setEditing] = useState(null); // { note, draft }, without a note for a new one
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [message, setMessage] = useState(null); // { text, isError, undo }

  const count = notes?.length || 0;
  const hasSearch = count >= SEARCH_FROM || !!search;
  const shown = findNotes(notes || [], hasSearch ? search : '');

  const handleSave = (text) => {
    const { note } = editing;
    setEditing(null);
    if (!note) setSearch(''); // else the new one could be hidden
    save(note ? updateNoteInDB(uid, note.id, text) : addNoteToDB(uid, text), () => {
      setMessage({ text: 'Not saved. Please try again.', isError: true });
      setEditing((open) => open || { note, draft: text }); // it comes back with everything that was typed
    });
  };

  const handleUndo = (id) => {
    setMessage(null);
    save(undoNoteDelete(uid, id), () => setMessage({ text: 'Not put back. Try again from Profile, under Recently Deleted.', isError: true }));
  };

  const handleDelete = () => {
    const { id } = editing.note;
    setEditing(null);
    setMessage({ text: 'Note deleted.', undo: () => handleUndo(id) });
    save(deleteNoteFromDB(uid, id), () => setMessage({ text: 'Not deleted. Please try again.', isError: true }));
  };

  return (
    <Box sx={{ maxWidth: 640, mx: 'auto' }}>
      <Cover
        lotus={['88% 40%', 190]}
        cover={(
          <Box sx={{ px: 3, pt: 2.25, pb: 1.75, minHeight: 92 }}>
            <Typography variant="h5" component="h1">Overall notes</Typography>
            <Typography variant="body2" sx={{ color: ON_CLOTH }}>{count ? `${count} ${count === 1 ? 'note' : 'notes'}` : 'Things to remember that belong to no day'}</Typography>
          </Box>
        )}
      >
        <Box sx={{ p: 1.5 }}>
          <Button fullWidth variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({})}>Write a note</Button>
        </Box>
      </Cover>
      <WaitingNote show={waiting} />

      {hasSearch && (
        <TextField
          fullWidth size="small" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)}
          inputProps={{ 'aria-label': 'Search notes' }} sx={{ mb: 2 }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
        />
      )}

      {!notes ? (
        <Card sx={{ p: 2 }} aria-label="Loading">{[1, 2, 3].map((i) => <Skeleton key={i} height={44} />)}</Card>
      ) : shown.length > 0 ? (
        <Box component="ul" aria-label="Overall notes" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {shown.slice(0, limit).map((note) => <Note key={note.id} note={note} onOpen={() => setEditing({ note })} />)}
        </Box>
      ) : (
        <Empty title={count ? 'No note found.' : 'No overall notes yet.'} />
      )}
      {shown.length > limit && <Button fullWidth onClick={() => setLimit((n) => n + PAGE)}>Show more ({shown.length - limit})</Button>}

      {editing && (
        <NoteDialog
          key={editing.note?.id || 'new'} text={editing.note?.text} draft={editing.draft}
          onSave={handleSave} onDelete={editing.note && handleDelete} onClose={() => setEditing(null)}
        />
      )}

      <Snackbar
        open={!!message} autoHideDuration={6000} onClose={(e, reason) => reason !== 'clickaway' && setMessage(null)}
        sx={{ bottom: { xs: 'calc(96px + env(safe-area-inset-bottom, 0px))', sm: 24 } }}
      >
        <Alert
          severity={message?.isError ? 'error' : 'success'} sx={{ width: '100%' }}
          onClose={message?.undo ? undefined : () => setMessage(null)}
          action={message?.undo && <Button color="inherit" size="small" onClick={message.undo}>Undo</Button>}
        >
          {message?.text}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default Notes;
