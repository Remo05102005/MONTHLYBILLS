import React, { useMemo, useState } from 'react';
import { Box, Button, Card, Chip, List, ListItemButton, ListItemText, MenuItem, TextField, Typography } from '@mui/material';
import { format } from 'date-fns';
import { MOODS, parseLocalDate } from '../utils/weightAnalytics';

const PAGE = 30;

/** Every weigh-in, newest first. Tap one to change or delete it. */
const WeightHistory = ({ weights, onOpen, onAdd }) => {
  const [chosenMonth, setMonth] = useState('all');
  const [limit, setLimit] = useState(PAGE);

  const { rows, months } = useMemo(() => {
    const values = weights.map((w) => w.weight);
    const [low, high] = [Math.min(...values), Math.max(...values)];
    const list = weights.map((w, i) => ({
      entry: w,
      month: format(w.date, 'yyyy-MM'),
      change: i + 1 < weights.length ? w.weight - weights[i + 1].weight : null,
      mark: low === high ? null : w.weight === low ? 'Lowest' : w.weight === high ? 'Highest' : null,
    }));
    return { rows: list, months: [...new Set(list.map((r) => r.month))] };
  }, [weights]);

  // The chosen month can go away with its last entry
  const month = months.includes(chosenMonth) ? chosenMonth : 'all';
  const shown = month === 'all' ? rows : rows.filter((r) => r.month === month);

  return (
    <>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 2 }}>
        {months.length > 1 ? (
          <TextField select size="small" label="Month" value={month} onChange={(e) => { setMonth(e.target.value); setLimit(PAGE); }} sx={{ minWidth: 140 }}>
            <MenuItem value="all">All</MenuItem>
            {months.map((m) => <MenuItem key={m} value={m}>{format(parseLocalDate(`${m}-01`), 'MMM yyyy')}</MenuItem>)}
          </TextField>
        ) : <span />}
        <Button variant="contained" onClick={onAdd}>Add weight</Button>
      </Box>
      {shown.length === 0 ? (
        <Typography color="text.secondary" align="center" sx={{ py: 4 }}>No weights yet.</Typography>
      ) : (
        <Card>
          <List disablePadding>
            {shown.slice(0, limit).map(({ entry: w, change, mark }) => (
              <ListItemButton key={w.id} divider onClick={() => onOpen(w)}>
                <ListItemText
                  sx={{ minWidth: 0, pr: 1 }}
                  primary={<>{format(w.date, 'EEE, d MMM yyyy')}{mark && <Chip component="span" size="small" variant="outlined" label={mark} sx={{ ml: 1 }} />}</>}
                  secondary={[MOODS.find((m) => m.value === w.mood)?.emoji, w.note, w.tags.join(', ')].filter(Boolean).join(' · ') || null}
                  secondaryTypographyProps={{ sx: { overflowWrap: 'anywhere' } }}
                />
                <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                  <Typography sx={{ fontWeight: 600 }}>{w.weight} kg</Typography>
                  {change != null && Math.abs(change) >= 0.05 && (
                    <Typography variant="caption" color="text.secondary">{change > 0 ? '+' : '−'}{Math.abs(change).toFixed(1)}</Typography>
                  )}
                </Box>
              </ListItemButton>
            ))}
          </List>
          {shown.length > limit && <Button fullWidth onClick={() => setLimit((n) => n + PAGE)}>Show more ({shown.length - limit})</Button>}
        </Card>
      )}
    </>
  );
};

export default WeightHistory;
