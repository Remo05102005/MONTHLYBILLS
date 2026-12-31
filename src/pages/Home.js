import React, { Suspense, useCallback, useMemo, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { syncWidgets } from '../firebase/widget';
import { withShortLimit } from '../utils/withTimeLimit';
import lazyPage from '../utils/lazyPage';
import { fetchTodos } from '../store/todoSlice';
import { isAnyWaiting, watchWaiting } from '../firebase/outbox';
import { getMonthReady } from '../firebase/transactions';
import { getSubcategoriesReady } from '../firebase/customSubcategories';
import { expenseCategories } from '../constants/categories';
import { KEEP_OPEN_TEXT, WAITING_TEXT } from '../components/WaitingNote';
import useSlow from '../hooks/useSlow';
import useOnReturn from '../hooks/useOnReturn';
import {
  Box,
  Backdrop,
  Typography,
  Grid,
  Button,
  Fab,
  Snackbar,
  Alert,
  useTheme,
  useMediaQuery,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { addTransactionAsync, setTransactions, deleteTransactionAsync, undoDeleteAsync, updateTransactionAsync, fetchTransactionsByMonth, refreshTransactionsByMonth } from '../store/transactionSlice';
import { getMonthYearPath } from '../utils/transactionPathUtils';
import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import TransactionList from '../components/TransactionList';
import AddTransactionModal from '../components/AddTransactionModal';
import { monthView } from '../core/monthView';
import { isNote } from '../utils/monthReport';
import EmptyMonth from '../components/EmptyMonth';
import MonthSummary from '../components/home/MonthSummary';
import MonthInsights from '../components/home/MonthInsights';
import QuickActions from '../components/home/QuickActions';
import MonthDialog from '../components/home/MonthDialog';
import TransactionDetails from '../components/home/TransactionDetails';
import MonthChartDialog, { preloadChart } from '../components/home/MonthChartDialog';
import DayDialog from '../components/home/DayDialog';
import { useAuth } from '../contexts/AuthContext';

// Large, and not needed for the first screen: the chat and the PDF viewer.
const SubbaraoChat = lazyPage(() => import('../components/AIAssistant'));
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
  const todos = useSelector(state => state.todos.todos);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [notice, setNotice] = useState(null); // { text, isDelete }
  const [chatWanted, setChatWanted] = useState(false);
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
  const [subbaraoOpen, setSubbaraoOpen] = useState(false);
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

  // The phone widget adds expenses while this page is in the background.
  useOnReturn(() => {
    dispatch(refreshTransactionsByMonth({ startDate: startOfMonth(selectedMonth), endDate: endOfMonth(selectedMonth) }));
  });

  // Once this page is there, get the chat, the chart and the report ready, so that they open at once.
  useEffect(() => {
    const timer = setTimeout(() => {
      SubbaraoChat.preload();
      preloadChart();
      // The report compares with the month before.
      if (currentUser) {
        getMonthReady(currentUser.uid, subMonths(new Date(), 1));
        getSubcategoriesReady(currentUser.uid, Object.keys(expenseCategories));
      }
    }, 5000);
    return () => clearTimeout(timer);
  }, [currentUser]);

  useEffect(() => {
    if (subbaraoOpen) setChatWanted(true);
  }, [subbaraoOpen]);

  const { entries: filteredTransactions, statistics, groups: groupedTransactions, chart: chartData } = useMemo(
    () => monthView(transactions, selectedMonth),
    [transactions, selectedMonth]
  );

  const monthEmpty = isKnown && !listLoading && filteredTransactions.length === 0;

  // Task statistics
  const taskStatistics = useMemo(() => {
    if (!todos || todos.length === 0) {
      return { pendingCount: 0 };
    }

    let pendingCount = 0;

    todos.forEach(todo => {
      if (!todo.completed) {
        pendingCount++; // Count all incomplete tasks
      }
    });

    return { pendingCount };
  }, [todos]);

  // These keep their identity, so that the parts of the page are only drawn again when their own data changes.
  const openReport = useCallback(() => navigate(`/report?month=${format(selectedMonth, 'yyyy-MM')}`), [navigate, selectedMonth]);
  const openChart = useCallback(() => setGraphModalOpen(true), []);
  const openChat = useCallback(() => setSubbaraoOpen(true), []);
  const pickMonth = useCallback(() => setOpenMonthDialog(true), []);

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
    try {
      if (editTransaction && editTransaction.id) {
        const { id, date } = editTransaction;
        // Pass the month bucket the record currently lives under so the DB layer
        // can move it (and clean up the old bucket) if the date was changed.
        const previousMonthYearPath = safeGetMonthYearPath(date);
        await run(
          (onKept) => dispatch(updateTransactionAsync({ id, transaction, previousMonthYearPath, onKept })).unwrap(),
          { done: note ? 'Note updated.' : 'Transaction updated successfully!', failed: 'The change was not saved. Please make it again.' }
        );
      } else {
        await run((onKept) => dispatch(addTransactionAsync({ transaction, onKept })).unwrap(), {
          done: note ? 'Note saved.' : 'Transaction added successfully!',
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
    <Box sx={{ p: isMobile ? 2 : 3, pb: isMobile ? 10 : 3 }}>
      {noAnswer && <Alert severity="info" sx={{ mb: 2 }}>{isKnown ? 'No internet. This is what this phone saw last.' : 'No internet. This month shows as soon as it is back.'}</Alert>}
      <Grid container spacing={3}>
        <Grid item xs={12}>
          <MonthSummary
            month={selectedMonth}
            statistics={statistics}
            count={filteredTransactions.filter((t) => !isNote(t)).length}
            isKnown={isKnown}
            loading={listLoading}
            onPickMonth={pickMonth}
          />
        </Grid>
      </Grid>
      {monthEmpty && <EmptyMonth month={selectedMonth} onAdd={() => setIsAddModalOpen(true)} />}

      <QuickActions isMobile={isMobile} onChart={openChart} onReport={openReport} onChat={openChat} />
      
      {!monthEmpty && (isKnown || listLoading) && <Box sx={{ mt: 4 }}>
        <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main' }}>
          Financial Overview
        </Typography>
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

      <MonthInsights transactions={filteredTransactions} />

      <Fab
        color="primary"
        sx={{ 
          position: 'fixed', 
          bottom: isMobile ? 16 : 24, 
          right: isMobile ? 16 : 24,
          zIndex: 1000,
        }}
        onClick={() => setIsAddModalOpen(true)}
      >
        <AddIcon />
      </Fab>

  {/* Todo Button - Always Visible */}
      <Box sx={{ position: 'fixed', bottom: 16, left: 16, zIndex: 1000 }}>
        <Fab
          color="primary"
          sx={{ 
            bgcolor: 'linear-gradient(45deg, #2196f3 30%, #21cbf3 90%)',
            '&:hover': {
              bgcolor: 'linear-gradient(45deg, #1976d2 30%, #00bcd4 90%)',
              transform: 'scale(1.1)',
            },
            transition: 'all 0.3s ease',
            boxShadow: '0 6px 25px rgba(33, 150, 243, 0.5)',
            position: 'relative',
            minWidth: 60,
            minHeight: 60
          }}
          onClick={() => navigate('/todo')}
        >
          📋
          {/* Always show badge with actual count */}
          <Box
            sx={{
              position: 'absolute',
              top: -8,
              right: -8,
              backgroundColor: taskStatistics.pendingCount > 0 ? 'error.main' : 'grey.500',
              color: 'white',
              borderRadius: '50%',
              width: 24,
              height: 24,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 'bold',
              boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
              animation: taskStatistics.pendingCount > 0 ? 'pulse 2s infinite' : 'none',
              zIndex: 1001,
              border: '2px solid white'
            }}
          >
            {taskStatistics.pendingCount}
          </Box>
        </Fab>
      </Box>

      {/* AI Assistant */}
      {chatWanted && (
        <Suspense fallback={<Backdrop open sx={{ zIndex: 1300 }}><CircularProgress color="inherit" /></Backdrop>}>
          <SubbaraoChat
            transactions={transactions}
            selectedMonth={selectedMonth}
            isOpen={subbaraoOpen}
            onClose={() => setSubbaraoOpen(false)}
          />
        </Suspense>
      )}

      <AddTransactionModal
        open={isAddModalOpen}
        onClose={() => { setIsAddModalOpen(false); setEditTransaction(null); }}
        onSave={handleSaveTransaction}
        initialData={editTransaction}
        selectedMonth={selectedMonth}
        onCustomSubcategoryAdded={handleCustomSubcategoryAdded}
      />

      <Snackbar
        open={!!error || !!notice || !!success}
        autoHideDuration={notice && !error ? null : 6000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        // Above the round buttons, so that the next expense can be added at once.
        sx={{ bottom: { xs: 96, sm: 96 } }}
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
      <Suspense fallback={<Backdrop open sx={{ zIndex: 1300 }}><CircularProgress color="inherit" /></Backdrop>}>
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
