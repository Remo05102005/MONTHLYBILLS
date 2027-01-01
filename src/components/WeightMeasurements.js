import React, { useMemo, useState } from 'react';
import {
  Box, Card, CardContent, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, Grid, IconButton, Snackbar, Alert,
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { format } from 'date-fns';
import { cardHead } from '../khata';
import { addMeasurementToDB, deleteMeasurementFromDB } from '../firebase/weight';
import useSaving from '../hooks/useSaving';
import WaitingNote from './WaitingNote';
import { MEASURE_FIELDS, summarizeMeasurements, parseLocalDate } from '../utils/weightAnalytics';

const emptyForm = () => ({
  date: format(new Date(), 'yyyy-MM-dd'),
  ...Object.fromEntries(MEASURE_FIELDS.map((f) => [f.key, ''])),
});

const WeightMeasurements = ({ uid, measurements }) => {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const { save: keep, waiting } = useSaving();
  const summary = useMemo(() => summarizeMeasurements(measurements), [measurements]);

  const save = () => {
    if (!form.date || form.date > format(new Date(), 'yyyy-MM-dd')) {
      setError('Pick today or an earlier date');
      return;
    }
    const data = { date: form.date, createdAt: new Date().toISOString() };
    let any = false;
    MEASURE_FIELDS.forEach(({ key }) => {
      const v = parseFloat(form[key]);
      if (!Number.isNaN(v) && v > 0) { data[key] = v; any = true; }
    });
    if (!any) { setError('Enter at least one measurement'); return; }
    setOpen(false);
    setForm(emptyForm());
    keep(addMeasurementToDB(uid, data), () => {
      setForm(form);
      setError('Not saved. Tap Add to try again.');
    });
  };

  const show = () => {
    // The page can be open since yesterday. After a refused save, what was typed is still here with its day.
    if (MEASURE_FIELDS.every(({ key }) => !form[key])) setForm(emptyForm());
    setOpen(true);
  };

  const remove = () => {
    setToDelete(null);
    keep(deleteMeasurementFromDB(uid, toDelete.id), () => setError('Not deleted. Please try again.'));
  };

  const recent = [...(measurements || [])].reverse().slice(0, 5);

  return (
    <Card sx={{ mb: 2 }}>
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', ...cardHead }}>
          <Typography variant="h6">Body measurements</Typography>
          <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={show}>Add</Button>
        </Box>

        <WaitingNote show={waiting} />

        {summary.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            The scale can stall while inches keep dropping. Log waist, hips and more every week or two (in cm).
          </Typography>
        ) : (
          <>
            <Grid container spacing={1} sx={{ mb: 2 }}>
              {summary.map((s) => (
                <Grid item xs={6} sm={4} key={s.key}>
                  <Box sx={{ p: 1.25, borderRadius: 2, bgcolor: 'action.hover', textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">{s.label}</Typography>
                    <Typography variant="h6" sx={{ lineHeight: 1.2 }}>{s.latest} cm</Typography>
                    <Typography
                      variant="caption"
                      sx={{ fontWeight: 600, color: s.change < 0 ? 'success.main' : s.change > 0 ? 'error.main' : 'text.secondary' }}
                    >
                      {s.count > 1 ? `${s.change > 0 ? '+' : ''}${s.change} cm since start` : 'first entry'}
                    </Typography>
                  </Box>
                </Grid>
              ))}
            </Grid>
            {recent.map((m) => (
              <Box key={m.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, borderTop: 1, borderColor: 'divider' }}>
                <Typography variant="body2" sx={{ flex: 1, py: 1 }}>
                  <Box component="span" sx={{ color: 'text.secondary' }}>{format(parseLocalDate(m.date), 'd MMM yyyy')}: </Box>
                  {MEASURE_FIELDS.filter((f) => m[f.key]).map((f) => `${f.label} ${m[f.key]}`).join(', ')}
                </Typography>
                <IconButton onClick={() => setToDelete(m)} aria-label="Delete measurement"><DeleteIcon fontSize="small" /></IconButton>
              </Box>
            ))}
          </>
        )}
      </CardContent>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Add measurements</DialogTitle>
        <DialogContent>
          <TextField
            fullWidth type="date" label="Date" value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
            InputLabelProps={{ shrink: true }} inputProps={{ max: format(new Date(), 'yyyy-MM-dd') }} sx={{ mt: 1, mb: 2 }}
          />
          <Grid container spacing={2}>
            {MEASURE_FIELDS.map((f) => (
              <Grid item xs={6} key={f.key}>
                <TextField
                  fullWidth size="small" type="number" label={`${f.label} (cm)`} value={form[f.key]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  inputProps={{ min: 0, step: 0.1 }}
                />
              </Grid>
            ))}
          </Grid>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Leave blank any you did not measure.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 3, pt: 2 }}>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={save}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!toDelete} onClose={() => setToDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete these measurements?</DialogTitle>
        <DialogContent>{toDelete && format(parseLocalDate(toDelete.date), 'd MMM yyyy')}</DialogContent>
        <DialogActions>
          <Button onClick={() => setToDelete(null)}>Keep them</Button>
          <Button color="error" variant="contained" onClick={remove}>Delete</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>
      </Snackbar>
    </Card>
  );
};

export default WeightMeasurements;
