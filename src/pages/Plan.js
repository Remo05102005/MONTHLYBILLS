import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { endOfMonth, format, startOfMonth } from 'date-fns';
import {
  Alert, Box, Button, CircularProgress, Collapse, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, InputAdornment, Paper, Snackbar, TextField, Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import BudgetBar from '../components/BudgetBar';
import { expenseCategories } from '../constants/categories';
import { useAuth } from '../contexts/AuthContext';
import { getPlan, payBill, removeBill, saveBill, saveBudgets } from '../firebase/plan';
import { fetchTransactionsByDateRange } from '../firebase/transactions';
import { withTimeLimit } from '../firebase/widget';
import useOnReturn from '../hooks/useOnReturn';
import { billsOfMonth, budgetProgress, hasBudget, perDay, rupees } from '../utils/monthPlan';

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
const FormDialog = ({ title, saveLabel, onSave, onClose, extra, children }) => {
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
          {extra && <Button color="error" disabled={busy} onClick={extra.onClick} sx={{ mr: 'auto' }}>{extra.label}</Button>}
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

function BillDialog({ bill, bills, onSave, onRemove, onClose }) {
  const [name, setName] = useState(bill.name || '');
  const [amount, setAmount] = useState(text(bill.amount));
  const [dueDay, setDueDay] = useState(text(bill.dueDay));
  const [removing, setRemoving] = useState(false);
  const save = async () => {
    const clean = name.trim();
    const day = Number(dueDay);
    if (!clean) return 'Give the bill a name.';
    if (bills.some((b) => b.id !== bill.id && b.name.toLowerCase() === clean.toLowerCase())) return `${clean} is on the list already.`;
    if (!(Number(amount) > 0)) return 'Enter the amount.';
    if (!(day >= 1 && day <= 31)) return 'Enter the day of the month, from 1 to 31.';
    return onSave({ id: bill.id, name: clean, amount: Number(amount), dueDay: day });
  };
  if (removing) {
    return (
      <FormDialog key="remove" title={`Remove ${bill.name}?`} saveLabel="Yes, remove" onSave={() => onRemove(bill)} onClose={onClose}>
        <DialogContentText>It leaves this list. Your saved expenses stay.</DialogContentText>
      </FormDialog>
    );
  }
  return (
    <FormDialog
      title={bill.id ? 'Edit bill' : 'Add a regular bill'}
      saveLabel="Save"
      onSave={save}
      onClose={onClose}
      extra={bill.id && { label: 'Remove', onClick: () => setRemoving(true) }}
    >
      <TextField autoFocus={!bill.id} fullWidth margin="dense" label="Name" placeholder="Rent" value={name} onChange={(e) => setName(e.target.value)} inputProps={{ maxLength: 60 }} />
      <MoneyField label="Usual amount" value={amount} onChange={setAmount} />
      <TextField
        fullWidth
        label="Due on day"
        value={dueDay}
        onChange={(e) => /^\d{0,2}$/.test(e.target.value) && setDueDay(e.target.value)}
        inputProps={{ inputMode: 'numeric' }}
        helperText="Day of the month, such as 5"
      />
    </FormDialog>
  );
}

function PayDialog({ bill, onPay, onClose }) {
  const [amount, setAmount] = useState(text(bill.amount));
  const save = async () => (Number(amount) > 0 ? onPay(bill, Number(amount)) : 'Enter the amount.');
  return (
    <FormDialog title={`${bill.name} paid?`} saveLabel="Yes, paid" onSave={save} onClose={onClose}>
      <DialogContentText>This adds it to today's expenses.</DialogContentText>
      <MoneyField label="Amount" value={amount} onChange={setAmount} />
    </FormDialog>
  );
}

const BillRow = ({ bill, first, onEdit, onPay }) => (
  <Box component="li" sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1.25, borderTop: first ? 0 : '1px solid', borderColor: 'divider' }}>
    <Box sx={{ minWidth: 0, flex: 1 }}>
      <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{bill.name}</Typography>
      <Typography variant="body2" color={bill.late ? 'error.main' : 'text.secondary'}>
        {bill.paid
          ? `${rupees(bill.paidAmount)} paid${bill.paidOn ? ` on ${format(bill.paidOn, 'd MMM')}` : ''}`
          : `${rupees(bill.amount)}, ${bill.late ? 'was due' : 'due'} ${format(bill.due, 'd MMM')}`}
      </Typography>
    </Box>
    <Button color="inherit" aria-label={`Edit ${bill.name}`} onClick={onEdit} sx={{ minHeight: 44 }}>Edit</Button>
    {bill.paid
      ? <CheckCircleIcon color="success" aria-label="Paid" sx={{ mx: 2 }} />
      : <Button variant="outlined" aria-label={`Mark ${bill.name} as paid`} onClick={onPay} sx={{ minHeight: 44 }}>Paid</Button>}
  </Box>
);

export default function Plan() {
  const { currentUser } = useAuth();
  const { uid } = currentUser;
  const [data, setData] = useState(null); // { plan, transactions, month }
  const [failed, setFailed] = useState(false);
  const [dialog, setDialog] = useState(null); // { kind, bill }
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
  const bills = useMemo(() => (data ? billsOfMonth(data.plan, data.transactions, data.month) : []), [data]);

  // A save that has no answer yet can still arrive later, so the page looks again then.
  const change = async (work, done) => {
    work.then(load, () => {});
    const result = await withTimeLimit(work);
    setMessage(typeof done === 'function' ? done(result) : done);
  };
  const close = () => setDialog(null);

  const unpaid = bills.filter((b) => !b.paid);

  return (
    <Box sx={{ maxWidth: { xs: 480, md: 920 }, mx: 'auto' }}>
      <Typography variant="h5" component="h1">Budget &amp; bills</Typography>
      <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>{format(data?.month || new Date(), 'MMMM yyyy')}</Typography>

      {failed && (
        <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }} onClick={load}>Try again</Button>}>
          Could not load. Check your internet.
        </Alert>
      )}
      {!data && !failed && <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress aria-label="Loading" /></Box>}

      {data && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, gap: 2, alignItems: 'start' }}>
          <Section
            id="budget"
            title="Budget"
            action={hasBudget(data.plan) && <Button onClick={() => setDialog({ kind: 'budget' })}>Edit</Button>}
          >
            {hasBudget(data.plan) ? (
              <Box sx={{ display: 'grid', gap: 2.5 }}>
                {progress.total && <BudgetBar label="Whole month" progress={progress.total} note={progress.total.perDay ? `, ${perDay(progress.total)}` : ''} />}
                {progress.categories.map((c) => <BudgetBar key={c.name} label={c.name} progress={c} />)}
              </Box>
            ) : (
              <>
                <Typography color="text.secondary" sx={{ mb: 2 }}>Decide how much to spend in a month, and see what is left.</Typography>
                <Button fullWidth variant="contained" onClick={() => setDialog({ kind: 'budget' })}>Set a budget</Button>
              </>
            )}
          </Section>

          <Section id="bills" title="Regular bills">
            {bills.length ? (
              <>
                <Typography variant="body2" color="text.secondary">
                  {unpaid.length ? `${rupees(unpaid.reduce((sum, b) => sum + b.amount, 0))} still to pay` : 'All paid this month'}
                </Typography>
                <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                  {bills.map((bill, i) => (
                    <BillRow
                      key={bill.id}
                      bill={bill}
                      first={i === 0}
                      onEdit={() => setDialog({ kind: 'bill', bill })}
                      onPay={() => setDialog({ kind: 'pay', bill })}
                    />
                  ))}
                </Box>
              </>
            ) : (
              <Typography color="text.secondary">Rent, electricity, phone: add them once, then tap Paid each month.</Typography>
            )}
            <Button fullWidth variant={bills.length ? 'outlined' : 'contained'} sx={{ mt: 2 }} onClick={() => setDialog({ kind: 'bill', bill: {} })}>
              Add a bill
            </Button>
          </Section>
        </Box>
      )}

      {dialog?.kind === 'budget' && (
        <BudgetDialog plan={data.plan} onClose={close} onSave={(budgets) => change(saveBudgets(uid, budgets), 'Budget saved')} />
      )}
      {dialog?.kind === 'bill' && (
        <BillDialog
          bill={dialog.bill}
          bills={bills}
          onClose={close}
          onSave={(bill) => change(saveBill(uid, bill), 'Bill saved')}
          onRemove={(bill) => change(removeBill(uid, bill.id), 'Bill removed')}
        />
      )}
      {dialog?.kind === 'pay' && (
        <PayDialog
          bill={dialog.bill}
          onClose={close}
          onPay={(bill, amount) => change(payBill(uid, bill, amount), (added) => (added ? `${bill.name} added to today's expenses` : `${bill.name} was added already`))}
        />
      )}
      <Snackbar open={!!message} autoHideDuration={4000} onClose={() => setMessage('')} message={message} />
    </Box>
  );
}
