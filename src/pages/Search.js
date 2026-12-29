import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { endOfMonth, format, isValid, startOfMonth, subMonths } from 'date-fns';
import { Alert, Box, Button, CircularProgress, InputAdornment, Paper, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useAuth } from '../contexts/AuthContext';
import { fetchAllTransactions, fetchTransactionsByDateRange } from '../firebase/transactions';
import { withTimeLimit } from '../firebase/widget';
import { rupees } from '../utils/monthPlan';
import { saveCsv, searchTransactions, sortNewestFirst } from '../utils/transactionSearch';

const PAGE = 50;

const fetchers = {
  year: (uid) => fetchTransactionsByDateRange(uid, startOfMonth(subMonths(new Date(), 11)), endOfMonth(new Date())),
  all: fetchAllTransactions,
};

const dayOf = (t) => {
  const date = new Date(t.date);
  return isValid(date) ? format(date, 'd MMM yyyy') : 'No date';
};

const sumOf = (transactions, income) =>
  transactions.reduce((sum, t) => ((t.type === 'income') === income ? sum + (Number(t.amount) || 0) : sum), 0);

export default function Search() {
  const { currentUser } = useAuth();
  const { uid } = currentUser;
  const [range, setRange] = useState('year');
  const [transactions, setTransactions] = useState(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [saveFailed, setSaveFailed] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setFailed(false);
    setTransactions(null);
    try {
      const records = await withTimeLimit(fetchers[range](uid), 30);
      if (mine === latest.current) setTransactions(sortNewestFirst(Object.entries(records || {}).map(([id, t]) => ({ ...t, id }))));
    } catch (error) {
      console.error('Error loading expenses to search:', error);
      if (mine === latest.current) setFailed(true);
    }
  }, [uid, range]);

  useEffect(() => {
    load();
    return () => { latest.current += 1; };
  }, [load]);
  useEffect(() => { setLimit(PAGE); }, [query, range]);

  const found = useMemo(() => (transactions ? searchTransactions(transactions, query) : []), [transactions, query]);
  const income = sumOf(found, true);

  const save = async () => {
    setSaveFailed(false);
    try {
      await saveCsv(found, `expenses-${format(new Date(), 'yyyy-MM-dd')}.csv`);
    } catch (error) {
      console.error('Error saving the spreadsheet:', error);
      setSaveFailed(true);
    }
  };

  return (
    <Box sx={{ maxWidth: 640, mx: 'auto' }}>
      <Typography variant="h5" component="h1" sx={{ mb: 2 }}>Search</Typography>
      <TextField
        fullWidth
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Petrol, rent, 500..."
        inputProps={{ 'aria-label': 'Search your expenses' }}
        InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon color="action" /></InputAdornment> }}
        sx={{ bgcolor: 'background.paper', borderRadius: 1 }}
      />
      <ToggleButtonGroup exclusive fullWidth size="small" value={range} onChange={(e, value) => value && setRange(value)} aria-label="How far back" sx={{ my: 2, bgcolor: 'background.paper' }}>
        <ToggleButton value="year" sx={{ textTransform: 'none', minHeight: 44 }}>Last 12 months</ToggleButton>
        <ToggleButton value="all" sx={{ textTransform: 'none', minHeight: 44 }}>Last 5 years</ToggleButton>
      </ToggleButtonGroup>

      {failed && (
        <Alert severity="error" action={<Button color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }} onClick={load}>Try again</Button>}>
          Could not load your expenses. Check your internet.
        </Alert>
      )}
      {!transactions && !failed && <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress aria-label="Loading" /></Box>}

      {transactions && !found.length && (
        <Typography color="text.secondary" sx={{ textAlign: 'center', py: 6 }}>
          {query.trim() ? `Nothing found for "${query.trim()}".` : 'No expenses yet.'}
        </Typography>
      )}
      {found.length > 0 && (
        <Paper sx={{ p: { xs: 2, sm: 3 }, borderRadius: 4 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
            <Box role="status">
              <Typography variant="h6" component="p">{rupees(sumOf(found, false))} spent</Typography>
              <Typography variant="body2" color="text.secondary">
                {found.length.toLocaleString('en-IN')} {found.length === 1 ? 'entry' : 'entries'}{income > 0 && `, ${rupees(income)} income`}
              </Typography>
            </Box>
            <Button variant="outlined" onClick={save} sx={{ flex: 'none', minHeight: 44 }}>Save for Excel</Button>
          </Box>
          {saveFailed && <Alert severity="error" sx={{ mt: 1 }}>Could not save the file. Try again.</Alert>}
          <Box component="ul" sx={{ listStyle: 'none', m: 0, mt: 1, p: 0 }}>
            {found.slice(0, limit).map((t) => (
              <Box component="li" key={t.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 1.25, borderTop: '1px solid', borderColor: 'divider' }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{[t.category, t.subCategory].filter(Boolean).join(' - ')}</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                    {[dayOf(t), t.description].filter(Boolean).join(', ')}
                  </Typography>
                </Box>
                <Typography sx={{ flex: 'none', fontWeight: 600, color: t.type === 'income' ? 'success.main' : 'text.primary' }}>
                  {t.type === 'income' ? '+' : ''}{rupees(t.amount)}
                </Typography>
              </Box>
            ))}
          </Box>
          {found.length > limit && <Button fullWidth onClick={() => setLimit((n) => n + PAGE)}>Show more</Button>}
        </Paper>
      )}
    </Box>
  );
}
