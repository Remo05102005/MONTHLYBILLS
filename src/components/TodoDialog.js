import React, { useState } from 'react';
import {
  Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography,
} from '@mui/material';
import { CATEGORIES, categoryLabel, dueOf, quickDates, toInput } from '../utils/todoList';

/** Everything about one task. Render it with key={todo.id}, so that each task starts with its own values. */
const TodoDialog = ({ todo, onSave, onDelete, onClose }) => {
  const [title, setTitle] = useState(todo.title || '');
  const [notes, setNotes] = useState(todo.description || '');
  const [category, setCategory] = useState(todo.category || null);
  const [due, setDue] = useState(toInput(dueOf(todo)));
  const [confirming, setConfirming] = useState(false);

  // A category that is not in the list (older tasks can have one) stays on offer.
  const values = CATEGORIES.map((c) => c.value);
  if (todo.category && !values.includes(todo.category)) values.push(todo.category);

  const submit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const changes = { title: title.trim(), description: notes.trim(), category };
    // Left alone, the stored deadline stays exactly as it is.
    if (due !== toInput(dueOf(todo))) changes.dueDate = due ? new Date(due).toISOString() : null;
    onSave(changes);
  };

  if (confirming) {
    return (
      <Dialog open onClose={() => setConfirming(false)} fullWidth maxWidth="xs">
        <DialogTitle>Delete this task?</DialogTitle>
        <DialogContent><Typography sx={{ overflowWrap: 'anywhere' }}>{todo.title}</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)}>Keep it</Button>
          <Button color="error" variant="contained" onClick={onDelete}>Delete</Button>
        </DialogActions>
      </Dialog>
    );
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit}>
        <DialogTitle>Edit task</DialogTitle>
        <DialogContent>
          <TextField fullWidth label="Task" value={title} onChange={(e) => setTitle(e.target.value)} sx={{ mt: 1, mb: 2 }} />
          <TextField fullWidth multiline maxRows={5} label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} sx={{ mb: 2 }} />
          <TextField
            fullWidth type="datetime-local" label="Do it by" value={due} onChange={(e) => setDue(e.target.value)}
            InputLabelProps={{ shrink: true }} sx={{ mb: 1 }}
          />
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
            {quickDates().map((q) => (
              <Chip key={q.label} label={q.label} variant="outlined" onClick={() => setDue(toInput(q.date))} />
            ))}
            {due && <Chip label="No date" variant="outlined" onClick={() => setDue('')} />}
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Category</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {values.map((v) => (
              <Chip
                key={v} label={categoryLabel(v)} color={v === category ? 'primary' : 'default'} aria-pressed={v === category}
                variant={v === category ? 'filled' : 'outlined'} onClick={() => setCategory(v === category ? null : v)}
              />
            ))}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="error" onClick={() => setConfirming(true)} sx={{ mr: 'auto' }}>Delete</Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={!title.trim()}>Save</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

export default TodoDialog;
