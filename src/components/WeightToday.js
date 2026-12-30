import React, { useState } from 'react';
import { Box, Button, Card, CardContent, LinearProgress, TextField, Typography } from '@mui/material';
import { format, isSameDay } from 'date-fns';
import { isWeight } from '../utils/weightAnalytics';

const MARGIN = 0.05; // smaller changes would read as 0.0

/** The weight now, one field for today's weight, and how far the goal is. */
const WeightToday = ({ latest, previous, bmi, journey, onLog, onEdit, onOtherDay, onSetGoal }) => {
  const [value, setValue] = useState('');
  const isLogged = !!latest && isSameDay(latest.date, new Date());
  const change = latest && previous ? latest.weight - previous.weight : 0;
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
        {latest && (
          <Box sx={{ mb: 2 }}>
            <Typography variant="body2" color="text.secondary">{isLogged ? 'Today' : format(latest.date, 'd MMM yyyy')}</Typography>
            <Typography variant="h4" component="p">{latest.weight} kg</Typography>
            <Typography variant="body2" color="text.secondary">
              {[
                previous && (Math.abs(change) < MARGIN ? 'Same as last time'
                  : `${Math.abs(change).toFixed(1)} kg ${change < 0 ? 'less' : 'more'} than last time`),
                bmi && `BMI ${bmi.value.toFixed(1)} (${bmi.label})`,
              ].filter(Boolean).join(' · ')}
            </Typography>
          </Box>
        )}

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

        {journey && journey.target != null ? (
          <Box sx={{ mt: 2 }}>
            <LinearProgress
              variant="determinate" value={journey.progressPct || 0} aria-label="Progress to the goal"
              sx={{ height: 10, borderRadius: 5, mb: 1 }}
            />
            <Typography variant="body2">
              {journey.remaining === 0 ? `You have reached your goal of ${journey.target.toFixed(1)} kg 🎉`
                : `${journey.remaining.toFixed(1)} kg to go to ${journey.target.toFixed(1)} kg`}
            </Typography>
          </Box>
        ) : <Box><Button size="small" onClick={onSetGoal}>Set a goal weight</Button></Box>}
      </CardContent>
    </Card>
  );
};

export default WeightToday;
