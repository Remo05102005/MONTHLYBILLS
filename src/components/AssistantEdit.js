import React, { useEffect, useState } from 'react';
import { Box, Button, MenuItem, TextField } from '@mui/material';
import { ExpandLess, ExpandMore } from '@mui/icons-material';

/** What is different from the card. Only this is checked and saved again. */
export const editsOf = (fields, values) =>
  Object.fromEntries(fields.filter((f) => String(values[f.name]) !== String(f.value)).map((f) => [f.name, values[f.name]]));

const Field = ({ field, values, onChange, disabled }) => {
  const { name, label, kind, options, dependsOn } = field;
  const value = values[name];
  const parent = dependsOn ? values[dependsOn] : null;
  const [choices, setChoices] = useState(Array.isArray(options) ? options : null);

  // Some choices follow from another field: the subcategories of a category.
  useEffect(() => {
    if (typeof options !== 'function') return undefined;
    let current = true;
    setChoices(null);
    options(parent).then((list) => { if (current) setChoices(list); }, () => { if (current) setChoices([]); });
    return () => { current = false; };
  }, [options, parent]);

  // While they load, or with nothing to choose and nothing filled in, there is no field.
  const free = kind !== 'choice' || (field.freeFor && field.freeFor === parent);
  if (!free && !(choices?.length || value)) return null;
  const list = free ? [] : [...new Set([...(value ? [value] : []), ...(choices || [])])];
  return (
    <TextField
      size="small"
      fullWidth
      label={label}
      value={value}
      disabled={disabled}
      select={!free}
      multiline={kind === 'long'}
      maxRows={8}
      type={kind === 'date' ? 'date' : 'text'}
      onChange={(e) => onChange(name, e.target.value)}
      InputLabelProps={kind === 'date' ? { shrink: true } : undefined}
      inputProps={{ ...(kind === 'amount' && { inputMode: 'decimal' }), ...((kind === 'text' || kind === 'long') && { maxLength: field.max || 200 }) }}
      sx={{ '& .MuiInputBase-input': { fontSize: 16 } }}
    >
      {free ? undefined : list.map((option) => <MenuItem key={option} value={option}>{option}</MenuItem>)}
    </TextField>
  );
};

/** The details of a change as a form, before it is saved. The fields come from the tool: see editable in src/ai/tools.js. */
export default function AssistantEdit({ fields, values, onChange, disabled }) {
  const [shown, setShown] = useState(null); // the record that is open
  const set = (name, value) => {
    const next = { ...values, [name]: value };
    fields.filter((f) => f.dependsOn === name).forEach((f) => { next[f.name] = ''; });
    onChange(next);
  };
  const form = (list) => (
    <Box sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
      {list.map((field) => <Field key={field.name} field={field} values={values} onChange={set} disabled={disabled} />)}
    </Box>
  );
  const groups = [...new Set(fields.map((f) => f.group).filter(Boolean))];
  if (!groups.length) return form(fields);
  // Several records: one is open at a time, or the card would be endless.
  return groups.map((group) => (
    <Box key={group} sx={{ mb: 0.5 }}>
      <Button
        fullWidth
        color="inherit"
        aria-expanded={shown === group}
        endIcon={shown === group ? <ExpandLess /> : <ExpandMore />}
        onClick={() => setShown(shown === group ? null : group)}
        sx={{ justifyContent: 'space-between', textAlign: 'left', textTransform: 'none', fontWeight: 400, px: 0.5 }}
      >
        {group}{fields.some((f) => f.group === group && String(values[f.name]) !== String(f.value)) && ' (edited)'}
      </Button>
      {shown === group && form(fields.filter((f) => f.group === group))}
    </Box>
  ));
}
