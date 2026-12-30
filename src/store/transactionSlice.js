import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { addTransactionToDB, updateTransactionInDB, deleteTransactionFromDB, fetchTransactionsByDateRange, fetchAllTransactions, lastSeenMonth } from '../firebase/transactions';
import { undoDelete } from '../firebase/trash';
import { getMonthYearPath } from '../utils/transactionPathUtils';
import { keepSame } from '../utils/keepSame';
import { auth } from '../firebase/config';

const initialState = {
  transactions: [],
  month: null, // the month that the list belongs to, such as '12_2026'. null: no month has been loaded yet
  loading: false,
  error: null
};

// Monotonic counter shared by every thunk that replaces the whole `transactions`
// list. Each such thunk stamps its own request, and only applies its result if
// no newer request has been issued since — otherwise a slow/out-of-order response
// (e.g. from rapidly navigating between months) could overwrite fresher data.
let latestReplaceRequestId = 0;
let openLoads = 0;
let refreshing = false;

// The key comes last: a record can hold an old `id` of its own.
const toList = (records) => Object.entries(records || {}).map(([id, t]) => ({ ...t, id }));

/** Puts the list on the screen, but only if something in it is different. Records that did not change stay the same objects. */
const show = (dispatch, getState, txs, month) => {
  const shown = getState().transactions;
  const next = shown.month === month ? keepSame(shown.transactions, txs) : txs;
  if (next !== shown.transactions || shown.month !== month) dispatch(setTransactions(next, month));
};

/** The list as this phone last saw it. Undefined if it does not know it, or if the copy cannot be read. */
const savedList = (uid, startDate) => {
  try {
    const last = lastSeenMonth(uid, startDate);
    return last && toList(last.value);
  } catch (error) {
    console.error('The saved copy could not be read:', error);
    return undefined;
  }
};

/** At the start: this month as it was last seen, until the database answers. */
export const showLastSeenMonth = (uid) => (dispatch, getState) => {
  const now = new Date();
  const last = getState().transactions.month === null && savedList(uid, now);
  if (last) dispatch(setTransactions(last, getMonthYearPath(now)));
};

/**
 * The month on the screen again, from what this phone knows: with every change that is made here, and not one more.
 * So a change shows before the database has confirmed it, and goes away when it is refused.
 */
const showOwnChanges = (uid) => (dispatch, getState) => {
  const { month } = getState().transactions;
  if (!month || auth.currentUser?.uid !== uid) return;
  const [number, year] = month.split('_').map(Number);
  const last = savedList(uid, new Date(year, number - 1, 1));
  if (last) show(dispatch, getState, last, month);
};

/** Runs a change. The screen follows as soon as it is safe on this phone, and once more when it is over. */
const change = async (dispatch, onKept, work) => {
  const { uid } = auth.currentUser;
  try {
    return await work(uid, () => {
      dispatch(showOwnChanges(uid));
      onKept?.();
    });
  } finally {
    dispatch(showOwnChanges(uid));
  }
};

const replaceTransactions = async (dispatch, getState, load, startDate = null) => {
  const uid = auth.currentUser.uid;
  const requestId = ++latestReplaceRequestId;
  // Until the database answers, and without internet it never does: the month as it was last seen.
  const month = startDate && getMonthYearPath(startDate);
  const last = startDate && savedList(uid, startDate);
  if (last) show(dispatch, getState, last, month);
  openLoads += 1;
  try {
    const txs = toList(await load(uid));
    // Also not after a logout: the reply belongs to the account that asked.
    if (requestId === latestReplaceRequestId && auth.currentUser?.uid === uid) {
      show(dispatch, getState, txs, month);
    }
    return txs;
  } catch (error) {
    console.error('Error fetching transactions:', error);
    throw error;
  } finally {
    openLoads -= 1;
  }
};

export const fetchTransactions = createAsyncThunk(
  'transactions/fetchTransactions',
  (_, { dispatch, getState }) => replaceTransactions(dispatch, getState, fetchAllTransactions)
);

export const fetchTransactionsForCurrentMonth = createAsyncThunk(
  'transactions/fetchTransactionsForCurrentMonth',
  (_, { dispatch, getState }) => {
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return replaceTransactions(dispatch, getState, (uid) => fetchTransactionsByDateRange(uid, startDate, endDate));
  }
);

export const fetchTransactionsByMonth = createAsyncThunk(
  'transactions/fetchTransactionsByMonth',
  ({ startDate, endDate }, { dispatch, getState }) =>
    replaceTransactions(
      dispatch,
      getState,
      (uid) => fetchTransactionsByDateRange(uid, startDate, endDate),
      startDate
    )
);

/**
 * Looks quietly for changes made elsewhere, such as expenses from the phone widget.
 * It gives way to everything else: a load that is open or starts meanwhile, and any
 * change to the list. The list is only replaced when something is really different.
 */
export const refreshTransactionsByMonth = ({ startDate, endDate }) => async (dispatch, getState) => {
  const uid = auth.currentUser?.uid;
  if (!uid || openLoads > 0 || refreshing) return;
  refreshing = true;
  const requestId = latestReplaceRequestId;
  const before = getState().transactions.transactions;
  const month = getMonthYearPath(startDate);
  try {
    const txs = toList(await fetchTransactionsByDateRange(uid, startDate, endDate));
    if (
      requestId === latestReplaceRequestId &&
      auth.currentUser?.uid === uid &&
      getState().transactions.transactions === before
    ) {
      show(dispatch, getState, txs, month);
    }
  } catch (error) {
    // Nobody asked for this, so what is on the screen simply stays.
    console.error('Error refreshing transactions:', error);
  } finally {
    refreshing = false;
  }
};

// Each of these calls onKept once the change is safe on this phone and on the screen. The promise ends when the
// database has answered, and that can take as long as the internet is away.

export const addTransactionAsync = createAsyncThunk(
  'transactions/addTransactionAsync',
  ({ transaction, onKept }, { dispatch }) => change(dispatch, onKept, (uid, kept) => addTransactionToDB(uid, transaction, kept))
);

export const updateTransactionAsync = createAsyncThunk(
  'transactions/updateTransactionAsync',
  ({ id, transaction, previousMonthYearPath, onKept }, { dispatch }) => change(
    dispatch, onKept, (uid, kept) => updateTransactionInDB(uid, id, transaction, previousMonthYearPath, kept)
  )
);

export const deleteTransactionAsync = createAsyncThunk(
  'transactions/deleteTransactionAsync',
  ({ id, monthYearPath, onKept }, { dispatch }) => change(dispatch, onKept, (uid, kept) => deleteTransactionFromDB(uid, id, monthYearPath, kept))
);

export const undoDeleteAsync = createAsyncThunk(
  'transactions/undoDeleteAsync',
  ({ id, onKept }, { dispatch }) => change(dispatch, onKept, (uid, kept) => undoDelete(uid, id, kept))
);

const transactionSlice = createSlice({
  name: 'transactions',
  initialState,
  reducers: {
    setTransactions: {
      prepare: (list, month = null) => ({ payload: list, meta: { month } }),
      reducer: (state, action) => {
        state.transactions = action.payload;
        state.month = action.meta.month;
      },
    },
    resetTransactions: (state) => {
      state.transactions = [];
      state.month = null;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTransactions.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchTransactions.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(fetchTransactions.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(fetchTransactionsByMonth.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchTransactionsByMonth.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(fetchTransactionsByMonth.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(deleteTransactionAsync.pending, (state) => {
        state.loading = true;
      })
      .addCase(deleteTransactionAsync.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(deleteTransactionAsync.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(updateTransactionAsync.pending, (state) => {
        state.loading = true;
      })
      .addCase(updateTransactionAsync.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(updateTransactionAsync.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(addTransactionAsync.pending, (state) => {
        state.loading = true;
      })
      .addCase(addTransactionAsync.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(addTransactionAsync.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to add transaction';
        console.error('addTransactionAsync rejected:', action.error);
      });
  }
});

export const { setTransactions, resetTransactions } = transactionSlice.actions;
export default transactionSlice.reducer; 