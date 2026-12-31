import React from 'react';
import { format } from 'date-fns';
import { Button, Typography } from '@mui/material';
import Empty from './Empty';

/** Shown on Home, right under the summary, instead of the list of a month that has nothing in it. */
export default function EmptyMonth({ month, onAdd }) {
  return (
    <Empty title={`Nothing in ${format(month, 'MMMM')} yet`} sx={{ mt: 1.75 }}>
      <Typography color="text.secondary" sx={{ mt: 0.5 }}>Add what you spend, and see it here day by day.</Typography>
      <Button variant="contained" size="large" onClick={onAdd} sx={{ mt: 2 }}>Add an expense</Button>
    </Empty>
  );
}
