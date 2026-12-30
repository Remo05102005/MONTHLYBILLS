import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addMonths, endOfMonth, format, isValid, parse, startOfMonth, subMonths } from 'date-fns';
import { Alert, Box, Button, ButtonBase, CircularProgress, Collapse, IconButton, Paper, Snackbar, Typography } from '@mui/material';
import BackIcon from '@mui/icons-material/ChevronLeft';
import NextIcon from '@mui/icons-material/ChevronRight';
import ExpandIcon from '@mui/icons-material/ExpandMore';
import PdfIcon from '@mui/icons-material/PictureAsPdf';
import { useAuth } from '../contexts/AuthContext';
import { watchWaiting } from '../firebase/outbox';
import { fetchTransactionsByDateRange, lastSeenRange } from '../firebase/transactions';
import useOnReturn from '../hooks/useOnReturn';
import lazyPage from '../utils/lazyPage';
import { withShortLimit } from '../utils/withTimeLimit';
import { comparisonText, itemText, monthReport, moreOrLess, rupees } from '../utils/monthReport';

const PdfPreviewDialog = lazyPage(() => import('../components/PdfPreviewDialog'));

const toList = (records) => Object.entries(records || {}).map(([id, t]) => ({ ...t, id }));

const rangeOf = (month, monthsBefore) => [startOfMonth(subMonths(month, monthsBefore)), endOfMonth(month)];

/** What the database has now. */
const loadMonths = async (uid, month, monthsBefore) => toList(await fetchTransactionsByDateRange(uid, ...rangeOf(month, monthsBefore)));

/** What this phone saw last. Undefined if a month is missing: sums and comparisons would then be wrong. */
const savedMonths = (uid, month, monthsBefore) => {
  const records = lastSeenRange(uid, ...rangeOf(month, monthsBefore));
  return records && toList(records);
};

// Seconds to wait for the database. With a saved copy there is something to show instead.
const patience = (saved) => (saved ? 10 : 30);

const monthFrom = (text) => {
  const month = parse(text || '', 'yyyy-MM', new Date());
  return isValid(month) ? month : startOfMonth(new Date());
};

const changeColor = (change) => {
  if (change === null || Math.abs(change) < 1) return 'text.secondary';
  return change > 0 ? 'error.main' : 'success.main';
};

/** One place the money went. A tap shows the entries behind it. */
function Item({ item, largest, previousName }) {
  const [open, setOpen] = useState(false);
  return (
    <Box component="li" sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
      <ButtonBase onClick={() => setOpen((o) => !o)} aria-expanded={open} sx={{ display: 'block', width: '100%', textAlign: 'left', py: 1.5 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
          <Typography sx={{ fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>{item.name}</Typography>
          <Box sx={{ display: 'flex', flex: 'none' }}>
            <Typography sx={{ fontWeight: 600 }}>{rupees(item.amount)}</Typography>
            <ExpandIcon color="action" sx={{ transform: open ? 'rotate(180deg)' : 'none' }} />
          </Box>
        </Box>
        <Box aria-hidden sx={{ height: 8, borderRadius: 1, bgcolor: 'action.hover', my: 0.75 }}>
          <Box sx={{ height: 8, borderRadius: 1, bgcolor: 'primary.main', width: `${largest > 0 ? Math.max(1, (item.amount / largest) * 100) : 0}%` }} />
        </Box>
        <Typography variant="body2" color="text.secondary">{itemText(item, previousName, rupees)}</Typography>
      </ButtonBase>
      <Collapse in={open} unmountOnExit>
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, pb: 1.5 }}>
          {item.entries.map((t) => (
            <Box component="li" key={t.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5 }}>
              <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                {[format(new Date(t.date), 'd MMM'), t.subCategory !== item.name && t.subCategory, t.description].filter(Boolean).join(', ')}
              </Typography>
              <Typography variant="body2" sx={{ flex: 'none' }}>{rupees(t.amount)}</Typography>
            </Box>
          ))}
        </Box>
      </Collapse>
    </Box>
  );
}

export default function Report() {
  const { currentUser } = useAuth();
  const { uid } = currentUser;
  const [params, setParams] = useSearchParams();
  const monthKey = format(monthFrom(params.get('month')), 'yyyy-MM');
  const month = useMemo(() => monthFrom(monthKey), [monthKey]);
  const [loaded, setLoaded] = useState(null); // { monthKey, transactions }
  const [failed, setFailed] = useState(false);
  const [building, setBuilding] = useState(false);
  const [pdf, setPdf] = useState(null);
  const [message, setMessage] = useState(null); // { severity, text }
  const latest = useRef(0);
  const shownMonth = useRef(monthKey);
  shownMonth.current = monthKey;

  // At once, until the database has answered.
  const saved = useMemo(() => savedMonths(uid, month, 1), [uid, month]);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setFailed(false);
    try {
      // An answer that comes after the time limit is still used.
      const work = loadMonths(uid, month, 1).then((transactions) => {
        if (mine !== latest.current) return;
        setLoaded({ monthKey, transactions });
        setFailed(false);
      });
      await withShortLimit(work, patience(saved));
    } catch (error) {
      console.error('Error loading the report:', error);
      if (mine === latest.current) setFailed(true);
    }
  }, [uid, month, monthKey, saved]);

  useEffect(() => {
    load();
    return () => { latest.current += 1; };
  }, [load]);
  useOnReturn(load);
  // Changes from an earlier visit have been sent, or were not used.
  useEffect(() => watchWaiting((news) => { if (news) load(); }), [load]);

  const transactions = loaded?.monthKey === monthKey ? loaded.transactions : saved;
  const report = useMemo(() => (transactions ? monthReport(transactions, month) : null), [transactions, month]);

  const go = (step) => setParams({ month: format(addMonths(month, step), 'yyyy-MM') }, { replace: true });

  const openPdf = async () => {
    setBuilding(true);
    try {
      const savedYear = savedMonths(uid, month, 11);
      let isSaved = false;
      const year = withShortLimit(loadMonths(uid, month, 11), patience(savedYear)).catch((error) => {
        if (!savedYear) throw error;
        isSaved = true;
        return savedMonths(uid, month, 11) || savedYear; // changed here meanwhile
      });
      const [{ generateMonthlyReport }, entries] = await Promise.all([import('../utils/reportGenerator'), year]);
      const doc = generateMonthlyReport(entries, month);
      const name = format(month, 'MMMM yyyy');
      // Not if another month is shown by now.
      if (shownMonth.current !== monthKey) return;
      setPdf({ doc, fileName: `report-${monthKey}.pdf`, title: `${name} report`, shareText: `Report for ${name}` });
      if (isSaved) setMessage({ severity: 'info', text: 'No internet. This PDF is made from what this phone saw last.' });
    } catch (error) {
      console.error('Error making the PDF:', error);
      setMessage({ severity: 'error', text: 'Could not make the PDF. Check your internet and try again.' });
    } finally {
      setBuilding(false);
    }
  };

  return (
    <Box sx={{ maxWidth: 640, mx: 'auto' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <IconButton onClick={() => go(-1)} aria-label="Month before" sx={{ width: 48, height: 48 }}><BackIcon /></IconButton>
        <Typography variant="h5" component="h1">{format(month, 'MMMM yyyy')}</Typography>
        <IconButton onClick={() => go(1)} disabled={month >= startOfMonth(new Date())} aria-label="Next month" sx={{ width: 48, height: 48 }}><NextIcon /></IconButton>
      </Box>

      {failed && (
        <Alert severity={report ? 'info' : 'error'} sx={{ mb: 2 }} action={<Button color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }} onClick={load}>Try again</Button>}>
          {report ? 'No internet. This is what this phone saw last.' : 'Could not load the report. Check your internet.'}
        </Alert>
      )}
      {!report && !failed && <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress aria-label="Loading" /></Box>}

      {report && !report.entries.length && (
        <Typography color="text.secondary" sx={{ textAlign: 'center', py: 6 }}>Nothing recorded this month.</Typography>
      )}
      {report && report.entries.length > 0 && (
        <>
          <Paper sx={{ p: { xs: 2, sm: 3 }, borderRadius: 4, mb: 2 }}>
            <Typography color="text.secondary">{report.running ? 'Spent so far' : 'Spent'}</Typography>
            <Typography variant="h4" component="p">{rupees(report.spent)}</Typography>
            <Typography sx={{ fontWeight: 600, color: changeColor(report.change) }}>{comparisonText(report, rupees)}</Typography>
            {report.biggest && (
              <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                Biggest change: {report.biggest.name}, {moreOrLess(report.biggest.change, rupees)}
              </Typography>
            )}
            <Box sx={{ display: 'flex', gap: 2, mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider', '& > *': { flex: 1, minWidth: 0 } }}>
              <Box>
                <Typography variant="body2" color="text.secondary">Earned</Typography>
                <Typography sx={{ fontWeight: 600 }}>{report.earned > 0 ? rupees(report.earned) : 'Not recorded'}</Typography>
              </Box>
              {report.earned > 0 && (
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    {report.saved < 0 ? 'Spent more than earned' : report.running ? 'Left so far' : 'Saved'}
                  </Typography>
                  <Typography sx={{ fontWeight: 600, color: report.saved < 0 ? 'error.main' : 'text.primary' }}>{rupees(Math.abs(report.saved))}</Typography>
                </Box>
              )}
            </Box>
          </Paper>

          {(report.items.length > 0 || report.gone.length > 0) && (
            <Paper sx={{ p: { xs: 2, sm: 3 }, borderRadius: 4, mb: 2 }}>
              <Typography variant="h6" component="h2" sx={{ mb: 1 }}>Where the money went</Typography>
              <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {report.items.map((item) => <Item key={`${monthKey} ${item.name}`} item={item} largest={report.items[0].amount} previousName={report.previousName} />)}
              </Box>
              {report.gone.length > 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ pt: 1.5, borderTop: '1px solid', borderColor: 'divider', overflowWrap: 'anywhere' }}>
                  Nothing this time: {report.gone.map((g) => `${g.name} (${rupees(g.amount)} in ${report.previousName})`).join(', ')}
                </Typography>
              )}
            </Paper>
          )}

          <Button fullWidth variant="outlined" onClick={openPdf} disabled={building} startIcon={building ? <CircularProgress size={20} /> : <PdfIcon />} sx={{ minHeight: 48 }}>
            {building ? 'Making the PDF' : 'Share or save as PDF'}
          </Button>
        </>
      )}

      {pdf && (
        <Suspense fallback={null}>
          <PdfPreviewDialog
            {...pdf}
            onClose={() => setPdf(null)}
            onDone={(text) => setMessage({ severity: 'success', text })}
            onError={(text) => setMessage({ severity: 'error', text })}
          />
        </Suspense>
      )}
      <Snackbar anchorOrigin={{ vertical: 'top', horizontal: 'center' }} open={!!message} autoHideDuration={6000} onClose={() => setMessage(null)}>
        {message ? <Alert severity={message.severity} onClose={() => setMessage(null)}>{message.text}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
}
