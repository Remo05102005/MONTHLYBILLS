import React, { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, InputBase } from '@mui/material';
import useVisibleHeight from '../hooks/useVisibleHeight';
import DiscardQuestion from './addExpense/DiscardQuestion';

const MAX = 20000;

/** Writes or changes one overall note. `text` is what is there already, and `draft` what was typed but not saved. */
const NoteDialog = ({ text = '', draft, onSave, onDelete, onClose }) => {
  const [words, setWords] = useState(draft ?? text);
  const [asking, setAsking] = useState(false);
  const { height, top } = useVisibleHeight(true);
  const isChanged = words.trim() !== text.trim();
  // A tap beside the window or the back key must not throw away a long note.
  const close = () => (isChanged ? setAsking(true) : onClose());

  return (
    <Dialog
      open onClose={close} fullWidth maxWidth="sm" aria-labelledby="note-title"
      sx={{ '& .MuiDialog-container': { alignItems: 'flex-start' } }}
      // Above the keyboard, so that Save can always be reached.
      PaperProps={{ sx: { m: 1, width: 'calc(100% - 16px)', maxHeight: 'none', mt: `calc(env(safe-area-inset-top, 0px) + 8px + ${top}px)`, height: `min(680px, calc(${height}px - env(safe-area-inset-top, 0px) - 20px))` } }}
    >
      <DialogTitle id="note-title">{onDelete ? 'Overall note' : 'New overall note'}</DialogTitle>
      {asking && <DiscardQuestion what={onDelete ? 'changes' : 'note'} onKeep={() => setAsking(false)} onDiscard={onClose} />}
      <DialogContent sx={{ display: 'flex' }}>
        <InputBase
          multiline autoFocus={!onDelete} value={words} onChange={(e) => { setWords(e.target.value); setAsking(false); }}
          placeholder="Write anything to remember. The first line is its title."
          inputProps={{ 'aria-label': 'Note text', autoCapitalize: 'sentences', maxLength: MAX }}
          sx={{ flex: 1, alignItems: 'flex-start', p: 0, height: 'fit-content', minHeight: '100%', lineHeight: 1.6, '& textarea': { minHeight: 120 } }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 2.5, pb: 2 }}>
        {onDelete && <Button color="error" onClick={onDelete} sx={{ mr: 'auto' }}>Delete</Button>}
        <Button onClick={close}>Cancel</Button>
        <Button variant="contained" disabled={!words.trim() || !isChanged} onClick={() => onSave(words.trim())}>Save</Button>
      </DialogActions>
    </Dialog>
  );
};

export default NoteDialog;
