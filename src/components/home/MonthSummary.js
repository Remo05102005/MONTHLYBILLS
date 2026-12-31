import React, { memo } from 'react';
import { Box, ButtonBase, IconButton, Typography } from '@mui/material';
import { ChevronLeft as BackIcon, ChevronRight as NextIcon, ExpandMore as PickIcon } from '@mui/icons-material';
import { format } from 'date-fns';
import { DISPLAY, EASE, ON_CLOTH, FOIL, foil, fold } from '../../khata';
import Cover from '../Cover';
import { categoryColor } from '../categoryVisuals';

const amount = { fontFamily: DISPLAY, lineHeight: 1.2, overflowWrap: 'anywhere' };

const Column = ({ label, value, note, color }) => (
  <Box sx={{ flex: 1, minWidth: 0, px: 2, py: 1.75 }}>
    <Typography variant="body2" color="text.secondary">{label}</Typography>
    <Typography sx={{ ...amount, fontSize: { xs: '1.375rem', sm: '1.625rem' }, color }}>{value}</Typography>
    <Typography variant="caption" component="div" color="text.secondary">{note}</Typography>
  </Box>
);

/** What was spent on each day, as small gold bars. The words are in the report; this is for a glance. */
const DayBars = ({ days }) => {
  const most = Math.max(...days);
  if (!(most > 0)) return null;
  return (
    <Box aria-hidden sx={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: 34, mx: 5, mb: 1, borderBottom: '1px solid rgba(237, 190, 88, 0.55)' }}>
      {days.map((spent, i) => (
        // The root keeps ordinary days apart when one day has the rent.
        <Box key={i} style={{ height: spent > 0 ? `${Math.max(10, Math.sqrt(spent / most) * 100)}%` : 2 }} sx={{ flex: 1, borderRadius: '2px 2px 0 0', transformOrigin: 'bottom', animation: `grow-up 480ms ${EASE}`, bgcolor: 'rgba(255, 233, 190, 0.35)', '&[style*="%"]': { bgcolor: FOIL } }} />
      ))}
    </Box>
  );
};

/** Where the month's money went: one bar, and the largest parts by name. */
const Split = ({ parts }) => {
  const total = parts.reduce((sum, part) => sum + part.amount, 0);
  if (!(total > 0)) return null;
  const shown = parts.length > 5 ? parts.slice(0, 4) : parts;
  const rest = total - shown.reduce((sum, part) => sum + part.amount, 0);
  const all = rest > 0.005 ? [...shown, { name: 'The rest', amount: rest }] : shown;
  return (
    <Box sx={{ px: 2, pt: 1.5, pb: 2, borderTop: '1px solid', borderColor: 'divider' }}>
      <Box aria-hidden sx={{ display: 'flex', gap: '2px', height: 12, borderRadius: '6px', overflow: 'hidden', transformOrigin: 'left', animation: `grow-right 560ms ${EASE}` }}>
        {all.map(({ name, amount: part }) => <Box key={name} style={{ flexGrow: part, flexBasis: 0, minWidth: 3, background: categoryColor(name) }} />)}
      </Box>
      <Box component="ul" aria-label="Where the money went" sx={{ listStyle: 'none', m: 0, mt: 1.25, p: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))', columnGap: 2, rowGap: 0.75 }}>
        {all.map(({ name, amount: part }) => (
          <Box component="li" key={name} sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, fontSize: '0.875rem', lineHeight: 1.35 }}>
            <Box aria-hidden style={{ background: categoryColor(name) }} sx={{ width: 10, height: 10, borderRadius: '3px', flex: 'none' }} />
            <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'text.secondary' }}>{name}</Box>
            <Box component="span" sx={{ fontWeight: 600 }}>{Math.max(1, Math.round((part / total) * 100))}%</Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

/**
 * The month's totals: the cover of the book, and its open page below.
 * Until the month is there, from this phone or from the database, they are not known. They are not 0.
 */
const MonthSummary = ({ month, statistics, days, parts, count, isKnown, loading, onPickMonth, onStep }) => {
  const note = (text) => (isKnown ? text : (loading && 'Loading') || '\u00a0');
  const rupees = (value) => (isKnown ? `${value < 0 ? '-' : ''}₹${Math.abs(value).toLocaleString('en-IN')}` : '–');
  const { income, expenses, savings, savingsRate, activeDays, avgDailyExpense } = statistics;
  const arrow = { color: 'inherit', width: 48, height: 48 };

  return (
    <Cover component="section" aria-label="This month" sx={{ mb: 0 }} cover={(
      <Box sx={{ textAlign: 'center' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 0.5, pt: 0.5 }}>
          <IconButton onClick={() => onStep(-1)} aria-label="Month before" sx={arrow}><BackIcon /></IconButton>
          <ButtonBase onClick={onPickMonth} aria-label={`${format(month, 'MMM yyyy').toUpperCase()}, choose a month`} sx={{ px: 1.5, height: 44, borderRadius: 4, gap: 0.5, fontSize: '1.0625rem', fontWeight: 600 }}>
            {format(month, 'MMMM yyyy')}
            <PickIcon fontSize="small" />
          </ButtonBase>
          <IconButton onClick={() => onStep(1)} aria-label="Next month" sx={arrow}><NextIcon /></IconButton>
        </Box>
        <Box key={format(month, 'yyyy-MM')} sx={{ px: 2, pt: 0.5, pb: 1.5, animation: `settle 280ms ${EASE}` }}>
          <div><Typography variant="body2" sx={{ color: ON_CLOTH }}>Total Expense</Typography></div>
          <Typography sx={{ ...amount, ...foil, fontSize: { xs: '3rem', sm: '3.5rem' } }}>{rupees(expenses)}</Typography>
          <Typography variant="body2" sx={{ color: ON_CLOTH }}>
            {note(`${activeDays} active ${activeDays === 1 ? 'day' : 'days'}, ${rupees(Math.round(avgDailyExpense))} a day`)}
          </Typography>
        </Box>
        <DayBars days={days} />
      </Box>
    )}
    >
      <Box sx={{ display: 'flex', backgroundImage: fold('50%') }}>
        <Column label="Total Income" value={rupees(income)} note={note(`${count} ${count === 1 ? 'transaction' : 'transactions'}`)} color="success.main" />
        <Column
          label="Remaining Balance"
          value={rupees(savings)}
          note={note(`${savings >= 0 ? 'Surplus' : 'Deficit'}, ${savingsRate.toFixed(1)}% rate`)}
          color={isKnown && savings < 0 ? 'primary.main' : 'text.primary'}
        />
      </Box>
      {isKnown && <Split parts={parts} />}
    </Cover>
  );
};

export default memo(MonthSummary);
