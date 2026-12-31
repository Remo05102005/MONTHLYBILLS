import React, { memo, useDeferredValue, useMemo, useState } from 'react';
import {
  Box,
  Typography,
  TextField,
  InputAdornment,
  IconButton,
  Table,
  TableHead,
  TableBody,
  TableCell,
  TableRow,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import { format, parseISO } from 'date-fns';
import Empty from './Empty';
import Loader from './Loader';
import { DISPLAY, FOIL, margin, page } from '../khata';
import { countText, isNote } from '../utils/monthReport';
import { categoryIcons, categorySeal } from './categoryVisuals';

// A month can hold hundreds of expenses. So the rows are plain elements that share one set of styles,
// instead of a dozen styled components each, and a row is only drawn again when its expense changes.

const rupees = (value) => `₹${Number(value).toLocaleString('en-IN')}`;
const dayNumber = (date) => format(parseISO(date), 'dd');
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

const pictures = {
  edit: <path d="M4 20l1-5L16 4a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3L9 19z" />,
  delete: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  note: <path d="M5 4h14v16H5zM8 9h8M8 13h8M8 17h5" />,
};
// One object for each category, so that a row costs no new style.
const seals = {};
const seal = (name) => (seals[name] ||= categorySeal(name));
const Picture = ({ children }) => <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;

const GUTTER = 50; // left of the double red line: the day, and below it what kind of entry it is

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' };

// One page of the book, with the days under each other.
const cardStyles = ({ palette, typography }) => ({
  '& .day': {
    backgroundImage: margin(GUTTER),
    '& + .day': { borderTop: `2px solid ${palette.primary.main}` },
    contentVisibility: 'auto', // days outside the screen cost nothing until they are scrolled to
  },
  '& .dayHead': {
    display: 'grid', gridTemplateColumns: `${GUTTER}px minmax(0, 1fr) auto`, alignItems: 'center', minHeight: 58, padding: '8px 14px 8px 0', cursor: 'pointer',
    backgroundImage: `${margin(GUTTER)}, linear-gradient(180deg, #FFF1CC, #FBE6B6)`, boxShadow: `inset 0 -1px 0 ${FOIL}`,
    '&:active': { backgroundColor: palette.action.hover },
  },
  '& .dayNumber': { fontFamily: DISPLAY, fontSize: 27, lineHeight: 1, textAlign: 'center', color: palette.primary.main },
  '& .dayWords': { paddingLeft: '14px', minWidth: 0 },
  '& .dayDate': { ...typography.body1, fontWeight: 700, fontSize: 15.5, lineHeight: 1.3, color: palette.text.primary },
  '& .dayCount': { ...typography.body2, fontSize: 12.5, color: palette.text.secondary },
  '& .daySums': { ...typography.body2, fontWeight: 600, fontSize: 14, lineHeight: 1.4, textAlign: 'right' },
  '& .in': { color: palette.success.main },
  '& .out': { color: palette.primary.main },
  '& .row': {
    display: 'grid', gridTemplateColumns: `${GUTTER}px minmax(0, 1fr) auto 72px`, alignItems: 'start', minHeight: 53, padding: '0 6px 0 0', cursor: 'pointer',
    borderTop: `1px solid ${palette.divider}`,
    '&:active': { backgroundColor: palette.action.hover },
  },
  '& .kind': { color: palette.primary.main, margin: '9px 0 0 -1px', justifySelf: 'center', boxSizing: 'border-box', width: 34, height: 34, padding: '6px', borderRadius: '50%', border: '1px solid', '& svg': { ...line, width: 20, height: 20, display: 'block' }, '&.diary': { color: palette.warning.main, backgroundColor: '#FDF1D3', borderColor: '#E5C678' } },
  '& .title': { ...typography.body1, padding: '16px 8px 10px 14px', fontWeight: 600, fontSize: 15.5, lineHeight: 1.35, color: palette.text.primary, overflowWrap: 'anywhere' },
  '& .words': {
    ...typography.body2, gridColumn: '2 / -1', margin: '-7px 10px 11px 14px', fontSize: 13.5, lineHeight: 1.4, color: palette.text.secondary, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', overflow: 'hidden',
    display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: '2',
  },
  // A note has only its words. The rest is one tap away.
  '& .row.note .words': { gridColumn: '2 / 4', margin: '13px 8px 11px 14px', fontSize: 15, color: palette.text.primary, WebkitLineClamp: '4' },
  '& .amount': { ...typography.body1, fontWeight: 700, fontSize: 16, lineHeight: 1.4, padding: '15px 4px 0 0', maxWidth: 130, color: palette.text.primary, overflowWrap: 'anywhere', textAlign: 'right' },
  '& .amount.income': { color: palette.success.main },
  '& .buttons': { display: 'flex', paddingTop: '7px' },
  '& .buttons button': {
    display: 'grid', placeItems: 'center', width: 36, height: 40, padding: 0, border: 0, borderRadius: '6px', background: 'none', color: palette.text.secondary, cursor: 'pointer',
    '&:hover, &:active': { backgroundColor: palette.action.selected, color: palette.primary.main },
    '&:focus-visible': { outline: `2px solid ${palette.primary.main}` },
    '& svg': { ...line, width: 17, height: 17 },
  },
});

const Buttons = ({ txn, onEdit, onDelete }) => {
  const kind = isNote(txn) ? 'note' : 'transaction';
  return (
    <div className="buttons">
      <button type="button" className="edit" aria-label={`Edit ${kind}`} onClick={(e) => { e.stopPropagation(); onEdit(txn); }}><Picture>{pictures.edit}</Picture></button>
      <button type="button" className="delete" aria-label={`Delete ${kind}`} onClick={(e) => { e.stopPropagation(); onDelete(txn); }}><Picture>{pictures.delete}</Picture></button>
    </div>
  );
};

const MobileRow = memo(({ txn, onOpen, onEdit, onDelete }) => {
  const note = isNote(txn);
  const income = txn.type === 'income';
  return (
    <div className={note ? 'row note' : 'row'} onClick={() => onOpen(txn)}>
      <div className={note ? 'kind diary' : 'kind'} style={note ? undefined : seal(txn.category)}>
        <Picture>{note ? pictures.note : categoryIcons[txn.category] || categoryIcons.Others}</Picture>
      </div>
      {!note && <div className="title">{categoryName(txn)}</div>}
      {!note && <div className={income ? 'amount income' : 'amount'}>{income && '+'}{rupees(Math.round(Number(txn.amount)))}</div>}
      {note && <div className="words">{txn.description}</div>}
      <Buttons txn={txn} onEdit={onEdit} onDelete={onDelete} />
      {!note && txn.description && <div className="words">{txn.description}</div>}
    </div>
  );
});

const MobileDay = memo(({ day, onDay, onOpen, onEdit, onDelete }) => {
  const { date, transactions, dayIncome, dayExpense } = day;
  return (
    // Its height before it is drawn is a guess, so that the page does not jump while scrolling
    <div className="day" style={{ containIntrinsicHeight: `auto ${60 + transactions.length * 60}px` }}>
      <div className="dayHead" onClick={() => onDay(day)}>
        <div className="dayNumber" aria-hidden="true">{dayNumber(date)}</div>
        <div className="dayWords">
          <div className="dayDate">{dayName(date)}</div>
          <div className="dayCount">{countText(transactions)}</div>
        </div>
        {!transactions.every(isNote) && (
          <div className="daySums">
            {dayIncome > 0 && <div className="in">+{rupees(dayIncome)}</div>}
            {(dayExpense > 0 || !dayIncome) && <div className="out">-{rupees(dayExpense)}</div>}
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
  return {
    '& tr:hover td:not([rowspan])': { backgroundColor: palette.action.hover },
    '& td': { ...typography.body2, padding: '10px 14px', textAlign: 'left', color: palette.text.primary, borderBottom: `1px solid ${palette.divider}` },
    '& .first td': { borderTop: `2px solid ${palette.primary.main}` },
    '& td[rowspan]': { verticalAlign: 'top', borderRight: `5px double ${palette.primary.light}`, width: 170 },
    '& .date': { fontFamily: DISPLAY, fontSize: 18, lineHeight: 1.3 },
    '& .sums': { ...typography.body2, fontWeight: 600 },
    '& .sums div + div': { marginTop: '1px' },
    '& .money': { textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600, fontSize: 15 },
    '& .balance': { textAlign: 'right', whiteSpace: 'nowrap', color: palette.text.secondary },
    '& .in, & td.in': { color: palette.success.main },
    '& .out, & td.out': { color: palette.primary.main },
    '& .kind': { textTransform: 'capitalize' },
    ...Object.fromEntries(Object.entries(cardStyles(theme)).filter(([name]) => name.includes('.buttons'))),
  };
};

const DesktopDay = memo(({ day, onEdit, onDelete }) => day.transactions.map((txn, idx) => {
  const note = isNote(txn);
  const color = note ? '' : txn.type === 'income' ? 'in' : 'out';
  return (
    <tr key={txn.id} className={idx ? undefined : 'first'}>
      {idx === 0 && (
        <td rowSpan={day.transactions.length}>
          <div className="date">{dayName(day.date)}</div>
          <div className="sums">
            {day.dayIncome > 0 && <div className="in">+{rupees(day.dayIncome)}</div>}
            {day.dayExpense > 0 && <div className="out">-{rupees(day.dayExpense)}</div>}
          </div>
        </td>
      )}
      <td>{format(new Date(txn.date), 'HH:mm')}</td>
      <td className={`kind ${color}`}>{txn.type}</td>
      <td>{note ? '' : categoryName(txn)}</td>
      <td style={{ whiteSpace: note ? 'pre-wrap' : undefined, overflowWrap: 'anywhere' }}>{txn.description}</td>
      <td className={`money ${txn.type === 'income' ? 'in' : ''}`}>{!note && rupees(txn.amount)}</td>
      <td className={txn.cumulativeSum >= 0 ? 'balance' : 'balance out'}>{rupees(txn.cumulativeSum)}</td>
      <td><Buttons txn={txn} onEdit={onEdit} onDelete={onDelete} /></td>
    </tr>
  );
}));

const NoTransactions = ({ searching }) => (
  <Empty title="No transactions found">
    <Typography color="text.secondary">{searching ? 'Try another word' : 'Add your first transaction to get started'}</Typography>
  </Empty>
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
        placeholder="Search this month"
        inputProps={{ 'aria-label': "Search this month's transactions by description or category" }}
        sx={{ mb: 1.75 }}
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
          <Box sx={empty ? undefined : { ...page, overflow: 'hidden' }}>{shownDays.map((day) => (
            <MobileDay key={day.date} day={day} onDay={onDay} onOpen={onOpen} onEdit={onEdit} onDelete={onDelete} />
          ))}</Box>
          {loading && empty && (
            <Box role="status" aria-label="Loading" sx={{ textAlign: 'center', py: 6 }}><Loader /></Box>
          )}
          {!loading && empty && <NoTransactions searching={!!query.trim()} />}
        </Box>
      ) : (
        <Box sx={{ ...page, overflow: 'auto' }}><Table>
          <TableHead>
            <TableRow>
              <TableCell>Date</TableCell>
              <TableCell>Time</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Category</TableCell>
              <TableCell>Description</TableCell>
              <TableCell align="right">Amount</TableCell>
              <TableCell align="right">Balance</TableCell>
              <TableCell aria-label="Actions" />
            </TableRow>
          </TableHead>
          <TableBody sx={tableStyles}>
            {shownDays.map((day) => <DesktopDay key={day.date} day={day} onEdit={onEdit} onDelete={onDelete} />)}
          </TableBody>
        </Table></Box>
      )}
    </>
  );
};

export default memo(TransactionList);
