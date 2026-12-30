import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { addTransactionToDB, updateTransactionInDB, deleteTransactionFromDB, fetchTransactionsByDateRange, fetchAllTransactions, lastSeenMonth } from '../firebase/transactions';
import { getMonthYearPath } from '../utils/transactionPathUtils';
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

const showsSame = (getState, txs, month) => {
  const shown = getState().transactions;
  return shown.month === month && JSON.stringify(txs) === JSON.stringify(shown.transactions);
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

const replaceTransactions = async (dispatch, getState, load, startDate = null) => {
  const uid = auth.currentUser.uid;
  const requestId = ++latestReplaceRequestId;
  // Until the database answers, and without internet it never does: the month as it was last seen.
  const month = startDate && getMonthYearPath(startDate);
  const last = startDate && savedList(uid, startDate);
  if (last && !showsSame(getState, last, month)) dispatch(setTransactions(last, month));
  openLoads += 1;
  try {
    const txs = toList(await load(uid));
    // Also not after a logout: the reply belongs to the account that asked.
    if (requestId === latestReplaceRequestId && auth.currentUser?.uid === uid && !(last && showsSame(getState, txs, month))) {
      dispatch(setTransactions(txs, month));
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
      getState().transactions.transactions === before &&
      !showsSame(getState, txs, month)
    ) {
      dispatch(setTransactions(txs, month));
    }
  } catch (error) {
    // Nobody asked for this, so what is on the screen simply stays.
    console.error('Error refreshing transactions:', error);
  } finally {
    refreshing = false;
  }
};

export const addTransactionAsync = createAsyncThunk(
  'transactions/addTransactionAsync',
  async (transaction) => {
    const uid = auth.currentUser.uid;
    // Write to Firebase and return the real push-id. Callers are responsible for
    // re-fetching whichever month range they're currently displaying afterward
    // (guessing "is this the currently viewed month" here caused stale/incorrect
    // optimistic state, since it compared against today's real date rather than
    // the month the user actually has selected).
    const id = await addTransactionToDB(uid, transaction);
    return { ...transaction, id };
  }
);

export const updateTransactionAsync = createAsyncThunk(
  'transactions/updateTransactionAsync',
  async ({ id, transaction, previousMonthYearPath }) => {
    const uid = auth.currentUser.uid;
    await updateTransactionInDB(uid, id, transaction, previousMonthYearPath);
    return { id, transaction };
  }
);

export const deleteTransactionAsync = createAsyncThunk(
  'transactions/deleteTransactionAsync',
  async ({ id, monthYearPath }) => {
    const uid = auth.currentUser.uid;
    await deleteTransactionFromDB(uid, id, monthYearPath);
    return id;
  }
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
      .addCase(deleteTransactionAsync.fulfilled, (state, action) => {
        state.loading = false;
        // Remove the deleted transaction from the state
        state.transactions = state.transactions.filter(txn => txn.id !== action.payload);
      })
      .addCase(deleteTransactionAsync.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(updateTransactionAsync.pending, (state) => {
        state.loading = true;
      })
      .addCase(updateTransactionAsync.fulfilled, (state, action) => {
        state.loading = false;
        // Update the transaction in the state
        const index = state.transactions.findIndex(txn => txn.id === action.payload.id);
        if (index !== -1) {
          // Replaced, as in the database: a note that was emptied must not stay.
          state.transactions[index] = { ...action.payload.transaction, id: action.payload.id };
        }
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
        // Caller re-fetches the currently viewed month's range after this resolves.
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