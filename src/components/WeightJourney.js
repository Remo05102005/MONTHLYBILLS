import React from 'react';
import {
  Alert, Box, Card, CardContent, Chip, Grid, Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from '@mui/material';
import { CheckCircle as CheckIcon, RadioButtonUnchecked as PendingIcon } from '@mui/icons-material';
import { format } from 'date-fns';

const signed = (n, digits = 1) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;

const Stat = ({ label, value, sub, color }) => (
  <Grid item xs={6} sm={4} sx={{ textAlign: 'center' }}>
    <Typography sx={{ fontWeight: 600, color }}>{value}</Typography>
    <Typography variant="caption" color="text.secondary" component="div">{label}</Typography>
    {sub && <Typography variant="caption" color="text.secondary" component="div">{sub}</Typography>}
  </Grid>
);

/** All the numbers behind the progress: pace, finish date, streaks, milestones and weekly averages. */
const WeightJourney = ({ journey: j }) => {
  if (!j) return null;
  const isLoss = j.direction !== 'gain';
  const colorOf = (n) => (!n ? undefined : (n < 0) === isLoss ? 'success.main' : 'error.main');
  const [finish, finishNote] = {
    reached: ['Reached 🎉'],
    date: [j.etaDate && format(j.etaDate, 'd MMM yyyy'), 'at this pace'],
    'wrong-way': ['Off course', 'moving away from the goal'],
    'no-pace': ['Not known yet', 'pace is too small or too new'],
  }[j.etaState] || ['--'];

  return (
    <Card sx={{ mb: 2 }}>
      <CardContent>
        <Typography variant="h6" sx={{ mb: 1.5 }}>All numbers</Typography>
        <Grid container spacing={1.5}>
          <Stat label="Total change" value={`${signed(j.changeFromStart)} kg`} color={colorOf(j.changeFromStart)} sub={`since ${format(j.startDate, 'd MMM yyyy')}`} />
          <Stat
            label="Weekly pace" value={j.weeklyRate == null ? '--' : `${signed(j.weeklyRate, 2)} kg`} color={colorOf(j.weeklyRate)}
            sub={j.requiredRate ? `needs ${j.requiredRate} kg a week` : undefined}
          />
          {j.target != null && <Stat label="Finish" value={finish} sub={finishNote} />}
          {j.goalDate && (
            <Stat label="Goal date" value={format(j.goalDate, 'd MMM yyyy')} sub={j.daysToGoalDate > 0 ? `${j.daysToGoalDate} days left` : undefined} />
          )}
          <Stat label="Lowest" value={`${j.lowest} kg`} />
          <Stat label="Highest" value={`${j.highest} kg`} />
          <Stat label="Days in a row" value={j.streak} sub={`best ${j.bestStreak}`} />
          <Stat label="Logged" value={`${j.logged30} of 30 days`} sub={`${j.entries} in all`} />
        </Grid>

        {j.insights.length > 0 && (
          <Box sx={{ mt: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
            {j.insights.map((ins) => <Alert key={ins.text} severity={ins.type} sx={{ py: 0 }}>{ins.text}</Alert>)}
          </Box>
        )}

        {j.milestones.length > 0 && (
          <>
            <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>Milestones</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {j.milestones.map((m) => (
                <Chip
                  key={m.kg} size="small" icon={m.reachedOn ? <CheckIcon /> : <PendingIcon />}
                  color={m.reachedOn ? 'success' : 'default'} variant={m.reachedOn ? 'filled' : 'outlined'}
                  label={`${m.isGoal ? 'Goal ' : ''}${m.level} kg${m.reachedOn ? ` · ${format(m.reachedOn, 'd MMM')}` : ''}`}
                />
              ))}
            </Box>
          </>
        )}

        {j.weekly.length > 1 && (
          <>
            <Typography variant="subtitle2" sx={{ mt: 2 }}>Weekly averages</Typography>
            <Table size="small" sx={{ '& td, & th': { px: 0.5, whiteSpace: 'nowrap' } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Week of</TableCell>
                  <TableCell align="right">Average</TableCell>
                  <TableCell align="right">Change</TableCell>
                  <TableCell align="right">Days</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {j.weekly.map((w) => (
                  <TableRow key={w.key}>
                    <TableCell>{format(w.start, 'd MMM')}</TableCell>
                    <TableCell align="right">{w.avg.toFixed(1)} kg</TableCell>
                    <TableCell align="right" sx={{ color: colorOf(w.change) }}>{w.change == null ? '--' : signed(w.change)}</TableCell>
                    <TableCell align="right">{w.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default WeightJourney;
