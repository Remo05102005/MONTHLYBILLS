import { removeUndefined } from '../utils/cleanObject';
import { ref, get, getDatabase, push, set, remove, update } from 'firebase/database';
import { lastSeen, learn, saveSafely, withWaiting } from './outbox';
import { getMonthYearPath, getMonthPathsInRange } from '../utils/transactionPathUtils';

/**
 * Add a transaction to the database using month/year structure
 * @param {string} uid - User ID
 * @param {Object} transaction - Transaction data
 * @returns {Promise<string>} Transaction ID
 */
export const addTransactionToDB = async (uid, transaction) => {
  try {
    const cleaned = removeUndefined(transaction);
    const monthYearPath = getMonthYearPath(cleaned.date);
    const db = getDatabase();
    
    // Generate a new transaction ID using push
    const newRef = ref(db, `users/${uid}/transactions/${monthYearPath}`);
    const newTransactionRef = push(newRef);
    
    // Set the transaction with the generated ID
    await saveSafely(uid, `transactions/${monthYearPath}/${newTransactionRef.key}`, { to: cleaned, isNew: true }, () => set(newTransactionRef, cleaned));

    return newTransactionRef.key;
  } catch (error) {
    console.error('Error adding transaction:', error);
    throw error;
  }
};

/**
 * Update a transaction in the database
 * @param {string} uid - User ID
 * @param {string} id - Transaction ID
 * @param {Object} transaction - Updated transaction data
 * @param {string} [previousMonthYearPath] - Month/year path the record currently lives under,
 *   used to migrate it if the (possibly edited) date now falls in a different month bucket.
 * @returns {Promise<void>}
 */
export const updateTransactionInDB = async (uid, id, transaction, previousMonthYearPath) => {
  try {
    const cleaned = removeUndefined(transaction);
    const monthYearPath = getMonthYearPath(cleaned.date);
    const db = getDatabase();

    // The record is replaced, so one that came from the phone widget loses its `widgetToken` here. That is
    // meant: the database rules then refuse the widget if it sends its first version once more.
    const path = `transactions/${monthYearPath}/${id}`;

    // If the date moved the record into a different month bucket, the old copy goes in the
    // same step, so that a lost connection cannot leave it twice or not at all.
    if (previousMonthYearPath && previousMonthYearPath !== monthYearPath) {
      const oldPath = `transactions/${previousMonthYearPath}/${id}`;
      const also = { [path]: cleaned };
      await saveSafely(uid, oldPath, { to: null, also }, () => update(ref(db, `users/${uid}`), { [oldPath]: null, ...also }));
    } else {
      await saveSafely(uid, path, { to: cleaned }, () => set(ref(db, `users/${uid}/${path}`), cleaned));
    }
  } catch (error) {
    console.error('Error updating transaction:', error);
    throw error;
  }
};

/**
 * Delete a transaction from the database
 * @param {string} uid - User ID
 * @param {string} id - Transaction ID
 * @param {string} [monthYearPath] - Month year path (optional, for optimization)
 * @returns {Promise<void>}
 */
export const deleteTransactionFromDB = async (uid, id, monthYearPath) => {
  try {
    // Without an id the path would be the whole month.
    if (!id) throw new Error('No transaction to delete');
    const db = getDatabase();
    
    if (monthYearPath) {
      // If month year path is provided, delete directly from that path
      const transactionRef = ref(db, `users/${uid}/transactions/${monthYearPath}/${id}`);
      await saveSafely(uid, `transactions/${monthYearPath}/${id}`, { to: null }, () => remove(transactionRef));
      
    } else {
      // Fallback: search through recent months (last 12 months) to find the transaction
      const now = new Date();
      const startDate = new Date(now.getFullYear(), now.getMonth() - 11, 1); // Last 12 months
      const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      
      const monthPaths = getMonthPathsInRange(startDate, endDate);
      
      for (const path of monthPaths) {
        const transactionRef = ref(db, `users/${uid}/transactions/${path}/${id}`);
        const snapshot = await get(transactionRef);
        
        if (snapshot.exists()) {
          await saveSafely(uid, `transactions/${path}/${id}`, { to: null }, () => remove(transactionRef));
          
          break;
        }
      }
    }
  } catch (error) {
    console.error('Error deleting transaction:', error);
    throw error;
  }
};

const fetchMonth = async (uid, monthYearPath) => {
  const snapshot = await get(ref(getDatabase(), `users/${uid}/transactions/${monthYearPath}`));
  return snapshot.val();
};

/** The month as this phone last saw it, with what is not sent yet. Undefined if it knows nothing of this month. */
export const lastSeenMonth = (uid, date) => lastSeen(uid, `transactions/${getMonthYearPath(date)}`);

/**
 * Fetch transactions by date range using the new month/year structure
 * @param {string} uid - User ID
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @returns {Promise<Object>} Combined transactions from all relevant months
 */
export const fetchTransactionsByDateRange = async (uid, startDate, endDate) => {
  try {
    const monthPaths = getMonthPathsInRange(startDate, endDate);
    const allTransactions = {};
    
    // All months at once: one after the other, each would wait for the one before.
    const months = await Promise.all(monthPaths.map((monthPath) => fetchMonth(uid, monthPath)));
    months.forEach((month, i) => {
      const list = `transactions/${monthPaths[i]}`;
      // Only a month that somebody opened is kept on the phone, and not the whole year of a report.
      Object.assign(allTransactions, monthPaths.length === 1 ? learn(uid, list, month) : withWaiting(uid, list, month));
    });
    
    return Object.keys(allTransactions).length > 0 ? allTransactions : null;
  } catch (error) {
    console.error('Error fetching transactions by date range:', error);
    throw error;
  }
};

/**
 * Fetch all transactions for a specific month
 * @param {string} uid - User ID
 * @param {string} monthYearPath - Month year path (e.g., "04_2025")
 * @returns {Promise<Object>} Transactions for the specified month
 */
export const fetchTransactionsForMonth = async (uid, monthYearPath) => {
  try {
    return learn(uid, `transactions/${monthYearPath}`, await fetchMonth(uid, monthYearPath)) || null;
  } catch (error) {
    console.error('Error fetching transactions for month:', error);
    throw error;
  }
};

/**
 * Fetch all transactions (legacy function for backward compatibility)
 * @param {string} uid - User ID
 * @returns {Promise<Object>} All transactions
 */
export const fetchAllTransactions = async (uid) => {
  try {
    const db = getDatabase();
    // Use a reasonable range - last 5 years to future 1 year
    const now = new Date();
    const startDate = new Date(now.getFullYear() - 5, 0, 1);
    const endDate = new Date(now.getFullYear() + 1, 11, 31);
    
    const monthPaths = getMonthPathsInRange(startDate, endDate);
    const allTransactions = {};
    
    // All months at once: one after the other, each would wait for the one before.
    const snapshots = await Promise.all(
      monthPaths.map((monthPath) => get(ref(db, `users/${uid}/transactions/${monthPath}`)))
    );
    snapshots.forEach((snapshot) => Object.assign(allTransactions, snapshot.val() || {}));
    
    return Object.keys(allTransactions).length > 0 ? allTransactions : null;
  } catch (error) {
    console.error('Error fetching all transactions:', error);
    throw error;
  }
};
