import React, { Suspense, useCallback, useMemo, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import Loader from '../components/Loader';
import { syncWidgets } from '../firebase/widget';
import { withShortLimit } from '../utils/withTimeLimit';
import lazyPage from '../utils/lazyPage';
import { fetchTodos } from '../store/todoSlice';
import { isAnyWaiting, watchWaiting } from '../firebase/outbox';
import { getMonthReady } from '../firebase/transactions';
import { getSubcategoriesReady } from '../firebase/customSubcategories';
import { expenseCategories } from '../constants/categories';
import { KEEP_OPEN_TEXT, WAITING_TEXT } from '../components/WaitingNote';
import { isBookMode, setBookMode } from '../utils/bookMode';
import useSlow from '../hooks/useSlow';
import useOnReturn from '../hooks/useOnReturn';
import {
  Box,
  Backdrop,
  Button,
  Snackbar,
  Alert,
  useTheme,
  useMediaQuery,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from '@mui/material';
import { addTransactionAsync, setTransactions, deleteTransactionAsync, undoDeleteAsync, updateTransactionAsync, fetchTransactionsByMonth, refreshTransactionsByMonth } from '../store/transactionSlice';
import { getMonthYearPath } from '../utils/transactionPathUtils';
import { addMonths, format, isSameDay, isSameMonth, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import TransactionList from '../components/TransactionList';
import AddTransactionModal from '../components/AddTransactionModal';
import { monthView } from '../core/monthView';
import { afterNewDay } from '../core/newDay';
import { isNote } from '../utils/monthReport';
import EmptyMonth from '../components/EmptyMonth';
import MonthSummary from '../components/home/MonthSummary';
import Heading from '../components/Heading';
import MonthInsights from '../components/home/MonthInsights';
import QuickActions from '../components/home/QuickActions';
import OverallNotes from '../components/home/OverallNotes';
import MonthDialog from '../components/home/MonthDialog';
import TransactionDetails from '../components/home/TransactionDetails';
import MonthChartDialog, { preloadChart } from '../components/home/MonthChartDialog';
import DayDialog from '../components/home/DayDialog';
import { useAuth } from '../contexts/AuthContext';

// Not needed for the first screen: the PDF viewer, and the book for those who chose it in the profile.
const KathaBook = lazyPage(() => import('../components/home/KathaBook'));
const PdfPreviewDialog = lazyPage(() => import('../components/PdfPreviewDialog'));

// getMonthYearPath throws on a missing/invalid date. Callers here only use the
// result as an optimization hint (the backend has its own fallback for a
// missing month path), so a bad date should degrade to "let the backend figure
// it out" rather than blocking the edit/delete entirely.
const safeGetMonthYearPath = (date) => {
  try {
    return getMonthYearPath(date);
  } catch (err) {
    console.error('Could not determine month path for transaction date:', date, err);
    return undefined;
  }
};

const DELETED = 'Transaction deleted successfully!';
const NOTE_DELETED = 'Note deleted.';
const isDeletedText = (text) => text === DELETED || text === NOTE_DELETED;

const Home = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { currentUser } = useAuth();
  const transactions = useSelector(state => state.transactions.transactions);
  const loadedMonth = useSelector(state => state.transactions.month);
  const listLoading = useSelector(state => state.transactions.loading);
  const noAnswer = useSlow(listLoading, 5000);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [notice, setNotice] = useState(null); // { text, isDelete }
  const [book, setBook] = useState(isBookMode);
  const [bookDay, setBookDay] = useState(() => new Date().getDate()); // the page that is open
  const [addDay, setAddDay] = useState(null); // the form writes on this day
  // Generated report waiting in the preview: { doc, fileName, title, text }
  const [pdfPreview, setPdfPreview] = useState(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const [openMonthDialog, setOpenMonthDialog] = useState(false);
  const [editTransaction, setEditTransaction] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [transactionToDelete, setTransactionToDelete] = useState(null);
  const [deletedId, setDeletedId] = useState(null); // the one that the message is about, for Undo
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState(null);
  const [graphModalOpen, setGraphModalOpen] = useState(false);

  useEffect(() => {
    if (currentUser) {
      dispatch(fetchTodos());
      syncWidgets(currentUser.uid);
      // Transaction data for the selected month is loaded by the effect below
      // (it also runs on mount/login since `currentUser` is one of its deps) —
      // dispatching a second, separate "current month" fetch here raced with it.
    } else {
      dispatch(setTransactions([]));
    }
    // eslint-disable-next-line
  }, [currentUser]);

  // Until the chosen month is there, from this phone or from the database, its totals are not known. They are not 0.
  const isKnown = loadedMonth === format(selectedMonth, 'MM_yyyy');

  // Fetch transactions when selected month changes. Before the screen is drawn, so that a month that this phone
  // has seen before shows at once.
  useLayoutEffect(() => {
    if (currentUser) {
      const startDate = startOfMonth(selectedMonth);
      const endDate = endOfMonth(selectedMonth);
      // A failed fetch here previously failed silently — the table would just
      // stay empty with no indication anything went wrong. Surface it instead.
      dispatch(fetchTransactionsByMonth({ startDate, endDate }))
        .unwrap()
        .catch((err) => {
          console.error('Error fetching transactions for selected month:', err);
          setError('Failed to load transactions for this month. Check your connection and try again.');
        });
    }
    // eslint-disable-next-line
  }, [selectedMonth, currentUser]);

  // Changes from an earlier visit have been sent.
  useEffect(() => watchWaiting((news) => {
    if (!news) return;
    if (news.refused) setNotice({ text: 'A change that waited on this phone was not used, because the record was changed elsewhere since.' });
    reloadMonth();
    // eslint-disable-next-line
  }), []);

  // The app can stay open for days. What showed today then moves on to the new day, and a new entry is written on it.
  // Gives what shows from now on. Not while the form is open, because the form would start again.
  const seenDay = useRef(new Date());
  const followToday = () => {
    const now = new Date();
    const next = !isAddModalOpen && afterNewDay({ seen: seenDay.current, now, month: selectedMonth, bookDay });
    if (!next) return { month: selectedMonth, bookDay };
    seenDay.current = now;
    setBookDay(next.bookDay);
    setSelectedMonth(next.month); // another one is loaded by this
    return next;
  };
  useEffect(() => {
    if (!isAddModalOpen) followToday();
    // eslint-disable-next-line
  }, [isAddModalOpen]);

  // The phone widget adds expenses while this page is in the background.
  useOnReturn(() => {
    if (followToday().month !== selectedMonth) return;
    dispatch(refreshTransactionsByMonth({ startDate: startOfMonth(selectedMonth), endDate: endOfMonth(selectedMonth) }));
  });

  // Once this page is there, get the chart and the report ready, so that they open at once.
  useEffect(() => {
    const timer = setTimeout(() => {
      preloadChart();
      // The report compares with the month before.
      if (currentUser) {
        getMonthReady(currentUser.uid, subMonths(new Date(), 1));
        getSubcategoriesReady(currentUser.uid, Object.keys(expenseCategories));
      }
    }, 5000);
    return () => clearTimeout(timer);
  }, [currentUser]);

  const { entries: filteredTransactions, statistics, groups: groupedTransactions, chart: chartData, spentPerDay, parts } = useMemo(
    () => monthView(transactions, selectedMonth),
    [transactions, selectedMonth]
  );

  const monthEmpty = isKnown && !listLoading && filteredTransactions.length === 0;

  // These keep their identity, so that the parts of the page are only drawn again when their own data changes.
  const openReport = useCallback(() => navigate(`/report?month=${format(selectedMonth, 'yyyy-MM')}`), [navigate, selectedMonth]);
  const openChart = useCallback(() => setGraphModalOpen(true), []);
  const pickMonth = useCallback(() => setOpenMonthDialog(true), []);
  // addMonths, because from the 31st setMonth skips the shorter months
  const stepMonth = useCallback((step) => setSelectedMonth((month) => addMonths(startOfMonth(month), step)), []);

  const writeOn = (date) => {
    const now = new Date();
    // Today has its own time, and another day the middle of it.
    setAddDay(isSameDay(date, now) ? null : new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12));
    setIsAddModalOpen(true);
  };
  const openForm = useRef(null);
  openForm.current = () => {
    const { month, bookDay: page } = followToday();
    if (book) writeOn(new Date(month.getFullYear(), month.getMonth(), Math.min(page, endOfMonth(month).getDate())));
    else setIsAddModalOpen(true);
  };
  const closeBook = () => { setBookMode(false); setBook(false); };

  // The round button of the menu (Layout.js) opens the form here, from every page. Asked once: loading the page again,
  // or coming back to it, must not open it another time.
  useEffect(() => {
    const open = () => openForm.current();
    window.addEventListener('add-entry', open);
    return () => window.removeEventListener('add-entry', open);
  }, []);
  const location = useLocation();
  useEffect(() => {
    if (!location.state?.add) return;
    setIsAddModalOpen(true);
    navigate('/', { replace: true, state: null });
  }, [location, navigate]);

  // Refresh the viewed month, so the table reflects a transaction that moved in or out of it.
  // It can run long after the tap, so it asks which month is shown by then.
  const shownMonth = useRef(selectedMonth);
  shownMonth.current = selectedMonth;
  const reloadMonth = () => dispatch(fetchTransactionsByMonth({ startDate: startOfMonth(shownMonth.current), endDate: endOfMonth(shownMonth.current) }));

  /** Says how a change went. Without internet the database waits instead of failing. */
  const followUp = async (work, { done, failed, id, onRefused }) => {
    const say = (setMessage, message) => {
      if (isDeletedText(done)) setDeletedId(id);
      setMessage(message);
    };
    try {
      await withShortLimit(work, 8);
      say(setSuccess, done);
    } catch (err) {
      if (!err.timedOut) throw err;
      say(setNotice, { text: isAnyWaiting(currentUser.uid) ? WAITING_TEXT : KEEP_OPEN_TEXT, isDelete: isDeletedText(done), isNote: done === NOTE_DELETED });
      work.then(() => { setNotice(null); say(setSuccess, done); }, () => { setNotice(null); setError(failed); onRefused?.(); });
    }
  };

  /**
   * Starts a change and waits only until it is safe on this phone. Then the list shows it already (transactionSlice.js),
   * and the database answers in its own time. Throws if it was refused before that, and calls onRefused if after.
   */
  const run = async (start, messages) => {
    let isKept = false;
    let onKept;
    const kept = new Promise((resolve) => { onKept = () => { isKept = true; resolve(); }; });
    const over = followUp(start(onKept), messages).catch((err) => {
      if (!isKept) throw err;
      console.error('A change was refused:', err);
      setError(messages.failed);
      messages.onRefused?.();
    });
    await Promise.race([kept, over]);
  };

  const undoDelete = async () => {
    const done = success === NOTE_DELETED || notice?.isNote ? 'The note is back.' : 'The transaction is back.';
    setSuccess(null);
    setNotice(null);
    const failed = 'Not put back. Try again from Profile, under Recently deleted.';
    try {
      await run((onKept) => {
        const work = dispatch(undoDeleteAsync({ id: deletedId, onKept })).unwrap();
        // Something newer can be in its place by now. Then that has to show.
        work.then(reloadMonth, () => {});
        return work;
      }, { done, failed });
    } catch (err) {
      console.error('Error restoring transaction:', err);
      setError(failed);
    }
  };

  const isFormOpen = useRef(false);
  isFormOpen.current = isAddModalOpen;

  /** False if it was not saved: then the form stays open with everything that was typed. */
  const handleSaveTransaction = async (transaction) => {
    const note = isNote(transaction);
    // On a day that is not in the month on the screen, the entry cannot be seen. So the message says where it is.
    const day = new Date(transaction.date);
    const where = isSameMonth(day, selectedMonth) ? '' : `${note ? 'Note' : 'Transaction'} saved on ${format(day, 'd MMM yyyy')}.`;
    try {
      if (editTransaction && editTransaction.id) {
        const { id, date } = editTransaction;
        // Pass the month bucket the record currently lives under so the DB layer
        // can move it (and clean up the old bucket) if the date was changed.
        const previousMonthYearPath = safeGetMonthYearPath(date);
        await run(
          (onKept) => dispatch(updateTransactionAsync({ id, transaction, previousMonthYearPath, onKept })).unwrap(),
          { done: where || (note ? 'Note updated.' : 'Transaction updated successfully!'), failed: 'The change was not saved. Please make it again.' }
        );
      } else {
        await run((onKept) => dispatch(addTransactionAsync({ transaction, onKept })).unwrap(), {
          done: where || (note ? 'Note saved.' : 'Transaction added successfully!'),
          failed: `The ${note ? 'note' : 'transaction'} was not saved. Please add it again.`,
          // The form is closed by then. It comes back with everything that was typed.
          onRefused: () => {
            if (isFormOpen.current) return;
            setEditTransaction(transaction);
            setIsAddModalOpen(true);
          },
        });
      }
      return true;
    } catch (err) {
      console.error('Error saving transaction:', err);
      setError('Not saved. Check your internet and tap Save again.');
      return false;
    }
  };

  // Handle custom subcategory addition
  const handleCustomSubcategoryAdded = () => {
    // Refresh the currently viewed month (not necessarily today's real month)
    // so new subcategories appear without stomping the displayed data.
    dispatch(fetchTransactionsByMonth({ startDate: startOfMonth(selectedMonth), endDate: endOfMonth(selectedMonth) }));
  };

  const handleCloseSnackbar = () => {
    setError(null);
    setSuccess(null);
    setNotice(null);
  };

  // These keep their identity, so that opening something does not draw the whole list again.
  const handleDayClick = useCallback((dayData) => {
    if (dayData && dayData.date) {
      setSelectedDay(dayData);
      setDayModalOpen(true);
    }
  }, []);
  const openDetails = useCallback((txn) => { setSelectedTransaction(txn); setDetailsModalOpen(true); }, []);
  const openEdit = useCallback((txn) => { setEditTransaction(txn); setIsAddModalOpen(true); }, []);
  const openDelete = useCallback((txn) => { setTransactionToDelete(txn); setDeleteDialogOpen(true); }, []);

  const noteToDelete = !!transactionToDelete && isNote(transactionToDelete);

  const handleCloseDayModal = () => {
    setDayModalOpen(false);
    setSelectedDay(null);
  };

  return (
    <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
      {noAnswer && <Alert severity="info" sx={{ mb: 2 }}>{isKnown ? 'No internet. This is what this phone saw last.' : 'No internet. This month shows as soon as it is back.'}</Alert>}
      {book && (
        <Suspense fallback={<Box sx={{ textAlign: 'center', py: 8 }}><Loader aria-label="Loading" /></Box>}>
          <KathaBook
            month={selectedMonth}
            days={groupedTransactions}
            isKnown={isKnown}
            loading={listLoading}
            day={bookDay}
            onDay={setBookDay}
            onStep={(step, day) => { stepMonth(step); setBookDay(day); }}
            onPickMonth={pickMonth}
            onOpen={openDetails}
            onAdd={writeOn}
            onClose={closeBook}
          />
        </Suspense>
      )}
      {!book && <>
      <MonthSummary
        month={selectedMonth}
        statistics={statistics}
        days={spentPerDay}
        parts={parts}
        count={filteredTransactions.filter((t) => !isNote(t)).length}
        isKnown={isKnown}
        loading={listLoading}
        onPickMonth={pickMonth}
        onStep={stepMonth}
      />
      <QuickActions onChart={openChart} onReport={openReport} />
      <OverallNotes uid={currentUser?.uid} />
      {monthEmpty && <EmptyMonth month={selectedMonth} onAdd={() => openForm.current()} />}

      {!monthEmpty && (isKnown || listLoading) && <Box sx={{ mt: 3 }}>
        <Heading>Day book</Heading>
        <TransactionList
          days={groupedTransactions}
          loading={listLoading && !(noAnswer && isKnown)}
          isMobile={isMobile}
          onDay={handleDayClick}
          onOpen={openDetails}
          onEdit={openEdit}
          onDelete={openDelete}
        />
      </Box>}

      {!monthEmpty && <MonthInsights transactions={filteredTransactions} />}
      </>}

      <AddTransactionModal
        open={isAddModalOpen}
        onClose={() => { setIsAddModalOpen(false); setEditTransaction(null); setAddDay(null); }}
        onSave={handleSaveTransaction}
        initialData={editTransaction}
        selectedMonth={selectedMonth}
        day={addDay}
        onCustomSubcategoryAdded={handleCustomSubcategoryAdded}
      />

      <Snackbar
        open={!!error || !!notice || !!success}
        autoHideDuration={notice && !error ? null : 6000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        // Above the round button, so that the next expense can be added at once.
        sx={{ bottom: { xs: 'calc(96px + env(safe-area-inset-bottom, 0px))', sm: 108 } }}
      >
        <Alert
          onClose={handleCloseSnackbar}
          severity={error ? 'error' : notice ? 'info' : 'success'}
          action={!error && (notice ? notice.isDelete : isDeletedText(success)) ? <Button color="inherit" size="small" onClick={undoDelete}>Undo</Button> : undefined}
          sx={{ width: '100%' }}
        >
          {error || notice?.text || success}
        </Alert>
      </Snackbar>

      {/* Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>{noteToDelete ? 'Delete Note' : 'Delete Transaction'}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Delete this {noteToDelete ? 'note' : 'transaction'}? You can put it back from Profile, under Recently deleted.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)} color="primary">
            Cancel
          </Button>
          <Button onClick={async () => {
            if (transactionToDelete) {
              try {
                // Derive the month bucket from the transaction's own date so deletes work
                // for any month. If the date can't be parsed, leave monthYearPath undefined
                // so deleteTransactionFromDB falls back to its 12-month scan instead of
                // blocking the delete entirely.
                const monthYearPath = safeGetMonthYearPath(transactionToDelete.date);
                const { id } = transactionToDelete;
                setDeleteDialogOpen(false); // at once, so that a second tap finds nothing to delete
                await run(
                  (onKept) => dispatch(deleteTransactionAsync({ id, monthYearPath, onKept })).unwrap(),
                  noteToDelete
                    ? { done: NOTE_DELETED, failed: 'The note was not deleted. Please try again.', id }
                    : { done: DELETED, failed: 'The transaction was not deleted. Please try again.', id }
                );
              } catch (err) {
                console.error('Error deleting transaction:', err);
                setError('Failed to delete transaction. Please try again.');
              }
            }
            setDeleteDialogOpen(false);
            setTransactionToDelete(null);
          }} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Preview any generated PDF before it is downloaded or shared */}
      {pdfPreview && (
      <Suspense fallback={<Backdrop open sx={{ zIndex: 1300 }}><Loader /></Backdrop>}>
      <PdfPreviewDialog
        doc={pdfPreview?.doc}
        fileName={pdfPreview?.fileName}
        title={pdfPreview?.title}
        shareText={pdfPreview?.text}
        onClose={() => setPdfPreview(null)}
        onDone={(msg) => setSuccess(msg)}
        onError={(msg) => setError(msg)}
      />
      </Suspense>
      )}

      <MonthDialog open={openMonthDialog} month={selectedMonth} onChange={setSelectedMonth} onClose={() => setOpenMonthDialog(false)} />

      <TransactionDetails
        open={detailsModalOpen}
        transaction={selectedTransaction}
        onClose={() => setDetailsModalOpen(false)}
        onEdit={openEdit}
        onDelete={openDelete}
        onDone={setSuccess}
        onError={setError}
      />

      <MonthChartDialog
        open={graphModalOpen}
        month={selectedMonth}
        chart={chartData}
        statistics={statistics}
        isMobile={isMobile}
        onClose={() => setGraphModalOpen(false)}
        onDone={setSuccess}
        onError={setError}
      />

      <DayDialog
        open={dayModalOpen}
        day={selectedDay}
        isMobile={isMobile}
        onClose={handleCloseDayModal}
        onPdf={setPdfPreview}
        onDone={setSuccess}
        onError={setError}
      />
    </Box>
  );
};

export default Home;
