import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { endOfMonth, format, startOfMonth } from 'date-fns';
import {
  Alert, Box, Button, CircularProgress, Collapse, Dialog, DialogActions, DialogContent,
  DialogTitle, InputAdornment, Paper, Snackbar, TextField, Typography,
} from '@mui/material';
import BudgetBar from '../components/BudgetBar';
import { expenseCategories } from '../constants/categories';
import { useAuth } from '../contexts/AuthContext';
import { getPlan, saveBudgets } from '../firebase/plan';
import { fetchTransactionsByDateRange } from '../firebase/transactions';
import { withTimeLimit } from '../firebase/widget';
import useOnReturn from '../hooks/useOnReturn';
import { budgetProgress, hasBudget, perDay } from '../utils/monthPlan';

const NOT_SAVED = 'Could not save. Check your internet and look here again before you retry.';

const Section = ({ id, title, action, children }) => (
  <Paper component="section" aria-labelledby={id} sx={{ p: { xs: 2, sm: 3 }, borderRadius: 4 }}>
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1, minHeight: 44 }}>
      <Typography id={id} variant="h6" component="h2">{title}</Typography>
      {action}
    </Box>
    {children}
  </Paper>
);

const MoneyField = ({ value, onChange, ...rest }) => (
  <TextField
    fullWidth
    value={value}
    onChange={(e) => /^\d{0,9}(\.\d{0,2})?$/.test(e.target.value) && onChange(e.target.value)}
    InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
    inputProps={{ inputMode: 'decimal' }}
    {...rest}
  />
);

// Every dialog here: a form that stays open, with a message, when saving fails.
const FormDialog = ({ title, saveLabel, onSave, onClose, children }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work) => {
    setBusy(true);
    setError('');
    try {
      const problem = await work();
      if (problem) setError(problem);
      else return onClose();
    } catch (err) {
      console.error('Error saving the plan:', err);
      setError(NOT_SAVED);
    }
    return setBusy(false);
  };
  return (
    <Dialog open fullWidth maxWidth="xs" onClose={() => !busy && onClose()} aria-labelledby="plan-form" PaperProps={{ sx: { borderRadius: 4 } }}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (!busy) run(onSave); }}>
        <DialogTitle id="plan-form">{title}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2 }}>
          {children}
          {error && <Alert severity="error">{error}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={busy}>{busy ? 'Saving...' : saveLabel}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

const text = (amount) => (amount ? String(amount) : '');

function BudgetDialog({ plan, onSave, onClose }) {
  const [total, setTotal] = useState(text(plan.total));
  const [limits, setLimits] = useState(() => Object.fromEntries(Object.keys(expenseCategories).map((n) => [n, text(plan.categories[n])])));
  const [open, setOpen] = useState(Object.keys(plan.categories).length > 0);
  const save = () => onSave({
    total: Number(total) || 0,
    categories: Object.fromEntries(Object.entries(limits).map(([n, v]) => [n, Number(v) || 0]).filter(([, v]) => v > 0)),
  });
  return (
    <FormDialog title="Monthly budget" saveLabel="Save" onSave={save} onClose={onClose}>
      <MoneyField autoFocus margin="dense" label="For the whole month" value={total} onChange={setTotal} helperText="Leave empty for no limit" />
      {!open && <Button onClick={() => setOpen(true)}>Set limits by category</Button>}
      <Collapse in={open} unmountOnExit>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5, pt: 1 }}>
          {Object.keys(limits).map((name) => (
            <MoneyField key={name} size="small" label={name} value={limits[name]} onChange={(v) => setLimits((all) => ({ ...all, [name]: v }))} />
          ))}
        </Box>
      </Collapse>
    </FormDialog>
  );
}

export default function Plan() {
  const { currentUser } = useAuth();
  const { uid } = currentUser;
  const [data, setData] = useState(null); // { plan, transactions, month }
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const latest = useRef(0);

  // What is on the screen stays until there is something newer.
  const load = useCallback(async () => {
    const mine = ++latest.current;
    const month = startOfMonth(new Date());
    setFailed(false);
    try {
      const [plan, records] = await withTimeLimit(Promise.all([getPlan(uid), fetchTransactionsByDateRange(uid, month, endOfMonth(month))]));
      const transactions = Object.entries(records || {}).map(([id, t]) => ({ ...t, id }));
      if (mine === latest.current) setData({ plan, transactions, month });
    } catch (error) {
      console.error('Error loading the plan:', error);
      if (mine === latest.current) setFailed(true);
    }
  }, [uid]);

  useEffect(() => {
    load();
    return () => { latest.current += 1; };
  }, [load]);
  useOnReturn(load);

  const progress = useMemo(() => data && budgetProgress(data.plan, data.transactions, data.month), [data]);

  // A save that has no answer yet can still arrive later, so the page looks again then.
  const change = async (work, done) => {
    work.then(load, () => {});
    await withTimeLimit(work);
    setMessage(done);
  };

  return (
    <Box sx={{ maxWidth: 480, mx: 'auto' }}>
      <Typography variant="h5" component="h1" sx={{ mb: 2 }}>Budget</Typography>

      {failed && (
        <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }} onClick={load}>Try again</Button>}>
          Could not load. Check your internet.
        </Alert>
      )}
      {!data && !failed && <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress aria-label="Loading" /></Box>}

      {data && (
        <Section
          id="budget"
          title={format(data.month, 'MMMM yyyy')}
          action={hasBudget(data.plan) && <Button onClick={() => setEditing(true)}>Edit</Button>}
        >
          {hasBudget(data.plan) ? (
            <Box sx={{ display: 'grid', gap: 2.5 }}>
              {progress.total && <BudgetBar label="Whole month" progress={progress.total} note={progress.total.perDay ? `, ${perDay(progress.total)}` : ''} />}
              {progress.categories.map((c) => <BudgetBar key={c.name} label={c.name} progress={c} />)}
            </Box>
          ) : (
            <>
              <Typography color="text.secondary" sx={{ mb: 2 }}>Decide how much to spend in a month, and see what is left.</Typography>
              <Button fullWidth variant="contained" onClick={() => setEditing(true)}>Set a budget</Button>
            </>
          )}
        </Section>
      )}

      {editing && (
        <BudgetDialog plan={data.plan} onClose={() => setEditing(false)} onSave={(budgets) => change(saveBudgets(uid, budgets), 'Budget saved')} />
      )}
      <Snackbar open={!!message} autoHideDuration={4000} onClose={() => setMessage('')} message={message} />
    </Box>
  );
}
