import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addMonths, endOfMonth, format, isValid, parse, startOfMonth, subMonths } from 'date-fns';
import { Alert, Box, Button, IconButton, Snackbar, Typography } from '@mui/material';
import BackIcon from '@mui/icons-material/ChevronLeft';
import NextIcon from '@mui/icons-material/ChevronRight';
import PdfIcon from '@mui/icons-material/PictureAsPdf';
import Loader from '../components/Loader';
import CategoryList from '../components/report/CategoryList';
import { Changes, DayByDay, Diary, Figures, Largest, Months, Pace, Section, Summary } from '../components/report/ReportParts';
import { useAuth } from '../contexts/AuthContext';
import { watchWaiting } from '../firebase/outbox';
import { fetchTransactionsByDateRange, lastSeenRange } from '../firebase/transactions';
import useOnReturn from '../hooks/useOnReturn';
import lazyPage, { loadOrReload } from '../utils/lazyPage';
import { withShortLimit } from '../utils/withTimeLimit';
import { lastMonths, monthReport } from '../utils/monthReport';

const PdfPreviewDialog = lazyPage(() => import('../components/PdfPreviewDialog'));

const toList = (records) => Object.entries(records || {}).map(([id, t]) => ({ ...t, id }));

const MONTHS_SHOWN = 6;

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

  // The months before those, for the last chart only: the rest of the report does not wait for them.
  const olderEnd = useMemo(() => subMonths(month, 2), [month]);
  const savedOlder = useMemo(() => savedMonths(uid, olderEnd, MONTHS_SHOWN - 3), [uid, olderEnd]);
  const [loadedOlder, setLoadedOlder] = useState(null); // { monthKey, transactions }, null if they could not be loaded
  const ready = !!transactions;
  useEffect(() => {
    if (!ready) return undefined;
    let current = true;
    const use = (list) => { if (current) setLoadedOlder({ monthKey, transactions: list }); };
    withShortLimit(loadMonths(uid, olderEnd, MONTHS_SHOWN - 3).then(use), patience(savedOlder)).catch(() => use(null));
    return () => { current = false; };
  }, [uid, olderEnd, monthKey, ready, savedOlder]);
  const answeredOlder = loadedOlder?.monthKey === monthKey;
  const older = (answeredOlder && loadedOlder.transactions) || savedOlder;
  const months = useMemo(
    () => (transactions && older ? lastMonths([...older, ...transactions], month, MONTHS_SHOWN) : null),
    [transactions, older, month],
  );

  const show = (date) => setParams({ month: format(date, 'yyyy-MM') }, { replace: true });
  const go = (step) => show(addMonths(month, step));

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
      const [{ generateMonthlyReport }, entries] = await Promise.all([loadOrReload(() => import('../utils/reportGenerator')), year]);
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

  const arrow = { width: 48, height: 48, color: 'inherit', '&.Mui-disabled': { color: 'inherit', opacity: 0.35 } };
  const head = (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 0.5, pt: 0.5 }}>
      <IconButton onClick={() => go(-1)} aria-label="Month before" sx={arrow}><BackIcon /></IconButton>
      <Typography component="h1" noWrap sx={{ fontSize: '1.0625rem', fontWeight: 600 }}>{format(month, 'MMMM yyyy')}</Typography>
      <IconButton onClick={() => go(1)} disabled={month >= startOfMonth(new Date())} aria-label="Next month" sx={arrow}><NextIcon /></IconButton>
    </Box>
  );

  return (
    <Box sx={{ maxWidth: 640, mx: 'auto' }}>
      <Summary report={report?.entries.length ? report : null} head={head} />

      {failed && (
        <Alert severity={report ? 'info' : 'error'} sx={{ mb: 2 }} action={<Button color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }} onClick={load}>Try again</Button>}>
          {report ? 'No internet. This is what this phone saw last.' : 'Could not load the report. Check your internet.'}
        </Alert>
      )}
      {!report && !failed && <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><Loader aria-label="Loading" /></Box>}

      {report && !report.entries.length && (
        <Typography color="text.secondary" sx={{ textAlign: 'center', py: 6 }}>Nothing recorded this month.</Typography>
      )}
      {report && report.entries.length > 0 && (
        <>
          <Button fullWidth variant="outlined" onClick={openPdf} disabled={building} startIcon={building ? <Loader size={20} /> : <PdfIcon />} sx={{ minHeight: 48, mb: 2 }}>
            {building ? 'Making the PDF' : 'Share or save as PDF'}
          </Button>
          <Figures report={report} />
          <Pace key={`pace ${monthKey}`} report={report} />
          {(report.items.length > 0 || report.gone.length > 0) && (
            <Section title="Where the money went"><CategoryList key={monthKey} report={report} /></Section>
          )}
          <Changes report={report} />
          <DayByDay key={`days ${monthKey}`} report={report} />
          <Largest report={report} />
          <Diary key={`diary ${monthKey}`} report={report} />
          {(months || !answeredOlder) && <Months months={months} count={MONTHS_SHOWN} running={report.running} onOpen={show} />}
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
