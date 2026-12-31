import React, { useState } from 'react';
import { Box, Button, Card, CardContent, TextField } from '@mui/material';
import { isSameDay } from 'date-fns';
import { isWeight } from '../utils/weightAnalytics';

/** One field for today's weight. The weight now and the goal are on the cover, above. */
const WeightToday = ({ latest, journey, onLog, onEdit, onOtherDay, onSetGoal }) => {
  const [value, setValue] = useState('');
  const isLogged = !!latest && isSameDay(latest.date, new Date());
  const isWrong = value !== '' && !isWeight(value);

  const submit = (e) => {
    e.preventDefault();
    if (!isWeight(value)) return;
    onLog(Number(value), () => setValue((typed) => typed || value));
    setValue('');
  };

  return (
    <Card sx={{ mb: 2 }}>
      <CardContent>
        {isLogged ? <Button variant="outlined" onClick={onEdit}>Change today's weight</Button> : (
          <Box component="form" onSubmit={submit} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }} noValidate>
            <TextField
              fullWidth type="number" label="Today's weight (kg)" value={value} onChange={(e) => setValue(e.target.value)}
              inputProps={{ step: 0.1, inputMode: 'decimal', enterKeyHint: 'done' }}
              error={isWrong && value.length > 1} helperText={isWrong && value.length > 1 ? 'Enter 20 to 400 kg' : undefined}
            />
            <Button type="submit" variant="contained" disabled={!isWeight(value)} sx={{ height: 56 }}>Save</Button>
          </Box>
        )}
        <Button size="small" onClick={onOtherDay} sx={{ mt: 1 }}>Add another day or a note</Button>

        {journey?.target == null && <Box><Button size="small" onClick={onSetGoal}>Set a goal weight</Button></Box>}
      </CardContent>
    </Card>
  );
};

export default WeightToday;
