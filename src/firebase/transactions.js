import { addData, updateData, deleteData, subscribeToData, queryData } from './database';
import { removeUndefined } from '../utils/cleanObject';
import { ref, query, orderByChild, startAt, endAt, get } from 'firebase/database';
import { realtimeDb } from './config';

const BACKUP_DATABASE_URL = 'https://back--up-default-rtdb.asia-southeast1.firebasedatabase.app';

const BACKUP_SERVICE_ACCOUNT = {
  "type": "service_account",
  "project_id": "back--up",
  "private_key_id": "REMOVED-KEY-ID",
  "private_key": "REMOVED-PRIVATE-KEY",
  "client_email": "firebase-adminsdk-fbsvc@back--up.iam.gserviceaccount.com",
  "client_id": "117754869080216026884",
  "auth_uri": "https://accounts.google.com/o/oauth2/auth",
  "token_uri": "https://oauth2.googleapis.com/token",
  "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
  "client_x509_cert_url": "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-fbsvc%40back--up.iam.gserviceaccount.com",
  "universe_domain": "googleapis.com"
};

const backupTransaction = async (uid, id, data) => {
  try {
    const url = `${BACKUP_DATABASE_URL}/users/${uid}/transactions/${id}.json`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!response.ok) {
      console.error('Backup failed:', response.status);
    }
  } catch (error) {
    console.error('Backup error:', error);
  }
};

export const addTransactionToDB = async (uid, transaction) => {
  const cleaned = removeUndefined(transaction);
  const id = await addData(`users/${uid}/transactions`, cleaned);
  await backupTransaction(uid, id, cleaned);
  return id;
};

export const updateTransactionInDB = async (uid, id, transaction) => {
  const cleaned = removeUndefined(transaction);
  await updateData(`users/${uid}/transactions/${id}`, cleaned);
  await backupTransaction(uid, id, cleaned);
};

export const deleteTransactionFromDB = async (uid, id) => {
  await deleteData(`users/${uid}/transactions/${id}`);
  await backupTransaction(uid, id, null);
};

export const subscribeToTransactions = (uid, callback) =>
  subscribeToData(`users/${uid}/transactions`, callback);

export const fetchTransactionsByDateRange = async (uid, startDate, endDate) => {
  try {
    const transactionsRef = ref(realtimeDb, `users/${uid}/transactions`);
    const transactionsQuery = query(
      transactionsRef,
      orderByChild('date'),
      startAt(startDate.toISOString()),
      endAt(endDate.toISOString())
    );
    
    const snapshot = await get(transactionsQuery);
    return snapshot.exists() ? snapshot.val() : null;
  } catch (error) {
    console.error('Error fetching transactions by date range:', error);
    throw error;
  }
}; 