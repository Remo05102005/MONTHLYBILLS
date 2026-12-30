import React from 'react';
import { format } from 'date-fns';
import { Box, Button, Typography } from '@mui/material';

/** Shown on Home, right under the summary, instead of the list of a month that has nothing in it. */
export default function EmptyMonth({ month, onAdd }) {
  return (
    <Box sx={{ mt: 3, px: 2, py: 3, textAlign: 'center', borderRadius: 3, bgcolor: 'background.paper', border: '2px dashed', borderColor: 'divider' }}>
      <Typography variant="h6" component="p">Nothing in {format(month, 'MMMM')} yet</Typography>
      <Typography color="text.secondary" sx={{ mt: 0.5 }}>Add what you spend, and see it here day by day.</Typography>
      <Button variant="contained" size="large" onClick={onAdd} sx={{ mt: 2 }}>Add an expense</Button>
    </Box>
  );
}
