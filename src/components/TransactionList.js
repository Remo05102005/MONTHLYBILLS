import React, { memo, useDeferredValue, useMemo, useState } from 'react';
import {
  Box,
  Typography,
  TextField,
  InputAdornment,
  IconButton,
  CircularProgress,
  Table,
  TableHead,
  TableBody,
  TableCell,
  TableRow,
} from '@mui/material';
import { alpha, darken, lighten } from '@mui/material/styles';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import { format, parseISO } from 'date-fns';
import { countText, isNote } from '../utils/monthReport';

// A month can hold hundreds of expenses. So the rows are plain elements that share one set of styles,
// instead of a dozen styled components each, and a row is only drawn again when its expense changes.

const rupees = (value) => `₹${Number(value).toLocaleString('en-IN')}`;
const dayName = (date) => format(parseISO(date), 'dd MMM yyyy');
const categoryName = (txn) => (txn.subCategory ? `${txn.category} - ${txn.subCategory}` : txn.category);

/** The days with only the matching expenses. A day where all of them match stays the same object. */
export const searchDays = (days, query) => {
  const q = query.trim().toLowerCase();
  if (!q) return days;
  const has = (text) => String(text || '').toLowerCase().includes(q);
  return days
    .map((day) => {
      const transactions = day.transactions.filter((t) => has(t.description) || has(t.category) || has(t.subCategory));
      return transactions.length === day.transactions.length ? day : { ...day, transactions };
    })
    .filter((day) => day.transactions.length > 0);
};

const scroller = (size, radius) => ({
  overflow: 'auto',
  whiteSpace: 'nowrap',
  '&::-webkit-scrollbar': { height: size },
  '&::-webkit-scrollbar-track': { background: 'rgba(0,0,0,0.05)', borderRadius: `${radius}px` },
  '&::-webkit-scrollbar-thumb': { background: 'rgba(0,0,0,0.2)', borderRadius: `${radius}px` },
  '&::-webkit-scrollbar-thumb:hover': { background: 'rgba(0,0,0,0.3)' },
});

const cardStyles = (theme) => {
  const { palette, typography } = theme;
  const roundButton = (color) => ({
    backgroundColor: palette[color].light,
    color: palette[color].contrastText,
    '&:hover': { backgroundColor: palette[color].main, transform: 'translateY(-1px)' },
  });
  return {
    '& .day': {
      marginBottom: '16px',
      borderRadius: '10px',
      overflow: 'hidden',
      backgroundColor: palette.background.paper,
      boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
      border: `1px solid ${palette.divider}`,
      contentVisibility: 'auto', // days outside the screen cost nothing until they are scrolled to
    },
    '& .dayHead': {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      position: 'relative',
      padding: '16px',
      cursor: 'pointer',
      borderBottom: `1px solid ${palette.divider}`,
      transition: 'background-color 0.2s ease',
      '&:hover': { backgroundColor: palette.action.hover },
      '&::before': {
        content: '""', position: 'absolute', top: 0, left: 0, right: 0, height: '3px', backgroundColor: palette.primary.main,
      },
    },
    '& .dayDate': { ...typography.h6, fontWeight: 600, fontSize: 18, color: palette.text.primary },
    '& .dayCount': { ...typography.body2, fontSize: 12, color: palette.text.secondary },
    '& .daySums': {
      ...typography.body2, fontWeight: 600, fontSize: 13, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px',
    },
    '& .in': { color: palette.success.main },
    '& .out': { color: palette.error.main },
    '& .rows': { padding: '16px', backgroundColor: 'rgba(255, 255, 255, 0.5)' },
    '& .row': {
      display: 'grid',
      gridTemplateColumns: '6px 1fr',
      marginBottom: '6px',
      borderRadius: '8px',
      backgroundColor: palette.background.paper,
      border: `1px solid ${palette.divider}`,
      cursor: 'pointer',
      transition: 'all 0.2s ease',
      '&:last-child': { marginBottom: 0 },
      '&:hover': { backgroundColor: palette.action.hover, transform: 'translateY(-1px)' },
    },
    '& .stripe': {
      backgroundColor: palette.error.main,
      borderTopLeftRadius: 2,
      borderBottomLeftRadius: 2,
      borderRight: '2px solid rgba(255,255,255,0.8)',
      '&.income': { backgroundColor: palette.success.main },
      '&.diary': { backgroundColor: palette.warning.main },
    },
    '& .cells': { display: 'grid', gridTemplateColumns: '1fr auto', gridTemplateRows: 'auto auto', gap: '2px', padding: '6px' },
    '& .title': { gridArea: '1 / 1 / 2 / 2', padding: '1.2px', borderRadius: '4px', overflow: 'hidden' },
    '& .title > div': scroller(2.5, 4),
    '& .title span': {
      ...typography.subtitle1, display: 'block', fontWeight: 600, fontSize: 12.5, color: palette.text.primary, minWidth: 'max-content',
    },
    '& .amount': { gridArea: '1 / 2 / 2 / 3', padding: '6px', borderRadius: '4px', minWidth: 75, maxWidth: 110, overflow: 'hidden' },
    '& .amount > div': scroller(3.5, 6),
    '& .amount span': {
      ...typography.body1, display: 'block', fontWeight: 700, fontSize: 13.5, color: palette.text.primary, textAlign: 'right', minWidth: 'max-content',
    },
    '& .note': { gridArea: '2 / 1 / 3 / 2', padding: '2.8px', borderRadius: '4px', maxHeight: 35, overflow: 'hidden' },
    '& .note > div': { ...scroller(2.5, 4), whiteSpace: 'normal', maxHeight: 25, '&::-webkit-scrollbar': { width: 2.5, height: 2.5 } },
    '& .note span': {
      ...typography.body2, display: 'block', fontSize: 10.5, color: palette.text.secondary, whiteSpace: 'pre-wrap', overflowWrap: 'break-word', lineHeight: 1.15, paddingRight: '2.8px',
    },
    // The words of a note, in place of a category and an amount. The rest is one tap away.
    '& .words': {
      ...typography.body2, gridArea: '1 / 1 / 2 / 2', alignSelf: 'center', margin: '4px 2.8px', fontSize: 12.5, color: palette.text.primary,
      whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', overflow: 'hidden', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: '4',
    },
    '& .words + .buttons': { gridArea: '1 / 2 / 2 / 3' },
    '& .buttons': { gridArea: '2 / 2 / 3 / 3', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '2.8px', paddingRight: '2.8px' },
    '& .buttons button': {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: 22,
      height: 22,
      padding: 0,
      border: 0,
      borderRadius: '50%',
      cursor: 'pointer',
      transition: 'all 0.2s ease',
    },
    '& .buttons svg': { width: 11, height: 11, fill: 'currentColor' },
    '& .buttons .edit': roundButton('primary'),
    '& .buttons .delete': roundButton('error'),
  };
};

const MobileRow = memo(({ txn, onOpen, onEdit, onDelete }) => (
  <div className="row" onClick={() => onOpen(txn)}>
    <div className={isNote(txn) ? 'stripe diary' : txn.type === 'income' ? 'stripe income' : 'stripe'} />
    <div className="cells">
      {isNote(txn) ? <div className="words">{txn.description}</div> : (
        <>
          <div className="title"><div><span>{categoryName(txn)}</span></div></div>
          <div className="amount"><div><span>{rupees(Math.round(Number(txn.amount)))}</span></div></div>
        </>
      )}
      {!isNote(txn) && txn.description && <div className="note"><div><span>{txn.description}</span></div></div>}
      <div className="buttons">
        <button type="button" className="edit" aria-label={isNote(txn) ? 'Edit note' : 'Edit transaction'} onClick={(e) => { e.stopPropagation(); onEdit(txn); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.9959.9959 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>
        </button>
        <button type="button" className="delete" aria-label={isNote(txn) ? 'Delete note' : 'Delete transaction'} onClick={(e) => { e.stopPropagation(); onDelete(txn); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" /></svg>
        </button>
      </div>
    </div>
  </div>
));

const MobileDay = memo(({ day, onDay, onOpen, onEdit, onDelete }) => {
  const { date, transactions, dayIncome, dayExpense } = day;
  return (
    // Its height before it is drawn is a guess, so that the page does not jump while scrolling
    <div className="day" style={{ containIntrinsicHeight: `auto ${107 + transactions.length * 76}px` }}>
      <div className="dayHead" onClick={() => onDay(day)}>
        <div>
          <div className="dayDate">{dayName(date)}</div>
          <div className="dayCount">{countText(transactions)}</div>
        </div>
        {!transactions.every(isNote) && (
          <div className="daySums">
            <div className="in">+{rupees(dayIncome)}</div>
            <div className="out">-{rupees(dayExpense)}</div>
          </div>
        )}
      </div>
      <div className="rows">
        {transactions.map((txn) => <MobileRow key={txn.id} txn={txn} onOpen={onOpen} onEdit={onEdit} onDelete={onDelete} />)}
      </div>
    </div>
  );
});

const tableStyles = (theme) => {
  const { palette, typography } = theme;
  const line = palette.mode === 'light' ? lighten(alpha(palette.divider, 1), 0.88) : darken(alpha(palette.divider, 1), 0.68);
  const button = (color) => ({ '&:hover': { backgroundColor: alpha(palette[color].main, palette.action.hoverOpacity) } });
  return {
    '& tr:nth-of-type(odd)': { backgroundColor: palette.action.hover },
    '& tr:hover': { backgroundColor: palette.action.selected },
    '& td': { ...typography.body2, padding: '16px', textAlign: 'left', color: palette.text.primary, borderBottom: `1px solid ${line}` },
    '& .date': { ...typography.subtitle2 },
    '& .sums': { ...typography.caption, color: palette.text.secondary },
    '& .sums span': { fontWeight: 600 },
    '& .big': { ...typography.body1, fontWeight: 500 },
    '& td.balance': { fontWeight: 'bold' },
    '& .in, & td.in': { color: palette.success.main },
    '& .out, & td.out': { color: palette.error.main },
    '& button': {
      ...typography.button,
      textTransform: 'none',
      fontWeight: 600,
      fontSize: '0.8125rem',
      padding: '4px 5px',
      border: 0,
      borderRadius: '8px',
      background: 'transparent',
      cursor: 'pointer',
      verticalAlign: 'middle',
    },
    '& .edit': { marginRight: '8px', ...button('primary') },
    '& .delete': button('error'),
  };
};

const DesktopDay = memo(({ day, onEdit, onDelete }) => day.transactions.map((txn, idx) => {
  const note = isNote(txn);
  const color = note ? '' : txn.type === 'income' ? 'in' : 'out';
  return (
    <tr key={txn.id}>
      {idx === 0 && (
        <td rowSpan={day.transactions.length}>
          <div className="date">{dayName(day.date)}</div>
          <span className="sums">
            <span className="in">Income: {rupees(day.dayIncome)}</span> |
            <span className="out">Expense: {rupees(day.dayExpense)}</span>
          </span>
        </td>
      )}
      <td className={txn.cumulativeSum >= 0 ? 'balance in' : 'balance out'}>{rupees(txn.cumulativeSum)}</td>
      <td>{format(new Date(txn.date), 'HH:mm')}</td>
      <td><div className={`big ${color}`}>{txn.type}</div></td>
      <td>{note ? '' : categoryName(txn)}</td>
      <td>{!note && <div className={`big ${color}`}>{rupees(txn.amount)}</div>}</td>
      <td style={note ? { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } : undefined}>{txn.description}</td>
      <td>
        <button type="button" className="edit" onClick={() => onEdit(txn)}><span role="img" aria-label="edit">✏️</span></button>
        <button type="button" className="delete" onClick={() => onDelete(txn)}><span role="img" aria-label="delete">🗑️</span></button>
      </td>
    </tr>
  );
}));

const NoTransactions = ({ searching }) => (
  <Box sx={{ 
    textAlign: 'center', 
    py: 6, 
    color: 'text.secondary',
    backgroundColor: 'background.paper',
    borderRadius: 3,
    border: '2px dashed',
    borderColor: 'divider',
    position: 'relative',
    overflow: 'hidden',
    '&::before': {
      content: '""',
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'linear-gradient(135deg, rgba(102, 126, 234, 0.15) 0%, rgba(118, 75, 162, 0.15) 100%)',
      opacity: 0.6
    }
  }}>
    <Typography variant="h5" sx={{ mb: 1, color: 'text.primary', fontWeight: 700 }}>
      No transactions found
    </Typography>
    <Typography variant="body1" sx={{ opacity: 0.8 }}>
      {searching ? 'Try another word' : 'Add your first transaction to get started'}
    </Typography>
    <Box sx={{ 
      mt: 3,
      display: 'inline-block',
      padding: 2,
      borderRadius: 50,
      backgroundColor: 'rgba(33, 150, 243, 0.1)',
      border: '1px solid rgba(33, 150, 243, 0.3)'
    }}>
      <Typography variant="caption" color="primary.main" sx={{ fontWeight: 700, letterSpacing: '1px' }}>
        + ADD TRANSACTION
      </Typography>
    </Box>
  </Box>
);

/** The search box and the month's expenses by day. The handlers must keep their identity, or every row is drawn again. */
const TransactionList = ({ days, loading, isMobile, onDay, onOpen, onEdit, onDelete }) => {
  const [query, setQuery] = useState('');
  // The letter shows at once. The list follows when the phone has time.
  const shownQuery = useDeferredValue(query);
  const shownDays = useMemo(() => searchDays(days, shownQuery), [days, shownQuery]);
  const empty = shownDays.length === 0;

  return (
    <>
      <TextField
        fullWidth
        size="small"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search this month's transactions by description or category..."
        sx={{ mb: 2 }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" color="action" />
            </InputAdornment>
          ),
          endAdornment: query && (
            <InputAdornment position="end">
              <IconButton size="small" onClick={() => setQuery('')} aria-label="Clear search">
                <ClearIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ),
        }}
      />
      {isMobile ? (
        <Box sx={cardStyles}>
          {shownDays.map((day) => (
            <MobileDay key={day.date} day={day} onDay={onDay} onOpen={onOpen} onEdit={onEdit} onDelete={onDelete} />
          ))}
          {loading && empty && (
            <Box role="status" aria-label="Loading" sx={{ textAlign: 'center', py: 6 }}><CircularProgress /></Box>
          )}
          {!loading && empty && <NoTransactions searching={!!query.trim()} />}
        </Box>
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Date</TableCell>
              <TableCell>Cumulative Balance</TableCell>
              <TableCell>Time</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Category</TableCell>
              <TableCell>Amount</TableCell>
              <TableCell>Description</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody sx={tableStyles}>
            {shownDays.map((day) => <DesktopDay key={day.date} day={day} onEdit={onEdit} onDelete={onDelete} />)}
          </TableBody>
        </Table>
      )}
    </>
  );
};

export default memo(TransactionList);
