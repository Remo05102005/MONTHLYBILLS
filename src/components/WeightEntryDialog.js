import React, { useState } from 'react';
import {
  Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { format } from 'date-fns';
import { MOODS, NOTE_TAGS, isWeight } from '../utils/weightAnalytics';

const today = () => format(new Date(), 'yyyy-MM-dd');

/** Adds a weigh-in, or changes one when `entry` is given. */
const WeightEntryDialog = ({ entry, onSave, onDelete, onClose }) => {
  const [date, setDate] = useState(entry ? format(entry.date, 'yyyy-MM-dd') : today());
  const [weight, setWeight] = useState(entry ? String(entry.weight) : '');
  const [mood, setMood] = useState(entry?.mood || null);
  const [tags, setTags] = useState(entry?.tags || []);
  const [note, setNote] = useState(entry?.note || '');
  const [confirming, setConfirming] = useState(false);

  // An old weight outside the usual range can stay as it is
  const isWeightOk = isWeight(weight) || (entry && Number(weight) === entry.weight);
  const isDateOk = !!date && date <= today();

  const submit = (e) => {
    e.preventDefault();
    if (isWeightOk && isDateOk) onSave({ date, weight: Number(weight), mood, tags, note: note.trim() });
  };

  if (confirming) {
    return (
      <Dialog open onClose={() => setConfirming(false)} fullWidth maxWidth="xs">
        <DialogTitle>Delete this weight?</DialogTitle>
        <DialogContent><Typography>{entry.weight} kg on {format(entry.date, 'd MMM yyyy')}</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)}>Keep it</Button>
          <Button color="error" variant="contained" onClick={onDelete}>Delete</Button>
        </DialogActions>
      </Dialog>
    );
  }

  const allTags = [...NOTE_TAGS, ...tags.filter((t) => !NOTE_TAGS.includes(t))];
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit} noValidate>
        <DialogTitle>{entry ? 'Edit weight' : 'Add weight'}</DialogTitle>
        <DialogContent>
          <TextField
            fullWidth type="number" label="Weight (kg)" value={weight} onChange={(e) => setWeight(e.target.value)}
            inputProps={{ step: 0.1, inputMode: 'decimal' }} sx={{ mt: 1, mb: 2 }}
            error={weight.length > 1 && !isWeightOk} helperText={weight.length > 1 && !isWeightOk ? 'Enter 20 to 400 kg' : undefined}
          />
          <TextField
            fullWidth type="date" label="Date" value={date} onChange={(e) => setDate(e.target.value)}
            InputLabelProps={{ shrink: true }} inputProps={{ max: today() }} sx={{ mb: 2 }}
            error={!isDateOk} helperText={isDateOk ? undefined : 'Pick today or an earlier day'}
          />
          <TextField
            fullWidth multiline maxRows={4} label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)}
            inputProps={{ maxLength: Math.max(280, note.length) }} sx={{ mb: 2 }}
          />
          <ToggleButtonGroup exclusive fullWidth value={mood} onChange={(e, v) => setMood(v)} aria-label="How do you feel?" sx={{ mb: 2 }}>
            {MOODS.map((m) => <ToggleButton key={m.value} value={m.value} aria-label={m.label} sx={{ fontSize: 22, py: 0.5 }}>{m.emoji}</ToggleButton>)}
          </ToggleButtonGroup>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {allTags.map((t) => {
              const on = tags.includes(t);
              return (
                <Chip
                  key={t} label={t} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} aria-pressed={on}
                  onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}
                />
              );
            })}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {entry && <Button color="error" onClick={() => setConfirming(true)} sx={{ mr: 'auto' }}>Delete</Button>}
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={!isWeightOk || !isDateOk}>Save</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

export default WeightEntryDialog;
