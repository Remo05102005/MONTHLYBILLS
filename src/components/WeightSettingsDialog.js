import React, { useState } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import { isWeight } from '../utils/weightAnalytics';

const text = (v) => (v == null ? '' : String(v));
const isHeight = (v) => Number(v) >= 50 && Number(v) <= 300;
const FIELDS = [
  { key: 'targetWeight', label: 'Goal weight (kg)', check: isWeight, wrong: 'Enter 20 to 400 kg' },
  { key: 'goalDate', label: 'Goal date (optional)', type: 'date' },
  { key: 'startWeight', label: 'Starting weight (optional)', check: isWeight, wrong: 'Enter 20 to 400 kg', help: 'Empty: your first weight' },
  { key: 'height', label: 'Height (cm)', check: isHeight, wrong: 'Enter 50 to 300 cm', help: 'For BMI' },
];

/** Goal and body details in one place. Hands back only what was changed; an emptied field is null. */
const WeightSettingsDialog = ({ settings, onSave, onClose }) => {
  const [before] = useState(() => Object.fromEntries([...FIELDS.map((f) => f.key), 'gender'].map((k) => [k, text(settings[k])])));
  const [form, setForm] = useState(before);
  const isBad = (f) => !!(f.check && form[f.key] !== '' && form[f.key] !== before[f.key] && !f.check(form[f.key]));

  const submit = (e) => {
    e.preventDefault();
    if (FIELDS.some(isBad)) return;
    const changes = {};
    Object.keys(form).filter((k) => form[k] !== before[k]).forEach((k) => {
      const isNumber = FIELDS.find((f) => f.key === k)?.check;
      changes[k] = form[k] === '' ? null : isNumber ? Number(form[k]) : form[k];
    });
    onSave(changes);
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit} noValidate>
        <DialogTitle>Goal and details</DialogTitle>
        <DialogContent>
          {FIELDS.map((f) => (
            <TextField
              key={f.key} fullWidth type={f.type || 'number'} label={f.label} value={form[f.key]}
              onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              InputLabelProps={f.type ? { shrink: true } : undefined} inputProps={f.type ? undefined : { step: 0.1, inputMode: 'decimal' }}
              error={isBad(f)} helperText={isBad(f) ? f.wrong : f.help} sx={{ mt: 1, mb: 1 }}
            />
          ))}
          <ToggleButtonGroup
            exclusive fullWidth value={form.gender || null} aria-label="Gender" sx={{ mt: 1 }}
            onChange={(e, v) => v && setForm({ ...form, gender: v })}
          >
            <ToggleButton value="male">Male</ToggleButton>
            <ToggleButton value="female">Female</ToggleButton>
          </ToggleButtonGroup>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={FIELDS.some(isBad)}>Save</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

export default WeightSettingsDialog;
