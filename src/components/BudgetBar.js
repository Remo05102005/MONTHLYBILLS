import React from 'react';
import { Box, LinearProgress, Typography } from '@mui/material';
import { rupees } from '../utils/monthPlan';

const colors = { fine: 'primary', close: 'warning', over: 'error' };

/** One limit: what it is for, how much is spent and how much is left. */
export default function BudgetBar({ label, progress, note }) {
  const { limit, spent, left, percent, state } = progress;
  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 1 }}>
        <Typography sx={{ fontWeight: 600 }}>{label}</Typography>
        <Typography>{rupees(spent)} of {rupees(limit)}</Typography>
      </Box>
      <LinearProgress
        variant="determinate"
        value={percent}
        color={colors[state]}
        aria-label={`${label}: ${rupees(spent)} of ${rupees(limit)} spent`}
        sx={{ height: 8, borderRadius: 4, my: 0.75 }}
      />
      <Typography variant="body2" color={state === 'over' ? 'error.main' : 'text.secondary'}>
        {state === 'over' ? `${rupees(-left)} over` : `${rupees(left)} left`}{note}
      </Typography>
    </Box>
  );
}
