import { ref, get, update, remove, runTransaction } from 'firebase/database';
import { realtimeDb } from './config';

// Deleted expenses, to-dos, weights and measurements wait in users/{uid}/trash, so that they can be put back.
//   trash/{id} = { from: 'transactions/12_2026/{id}', data, deletedAt }
// The delete and the copy are one update: there is never a moment in which the record is in neither place.

const WAIT_FOR_DATABASE = 3000;

const readRecord = (uid, from) => {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('No answer from the database')), WAIT_FOR_DATABASE); });
  return Promise.race([get(ref(realtimeDb, `users/${uid}/${from}`)).then((snapshot) => snapshot.val()), limit])
    .finally(() => clearTimeout(timer));
};

/**
 * @param {string} from Path below the account, ending in the id of the record
 * @param {Object} [known] The record as the app shows it: used when there is no internet to read it
 */
export const moveToTrash = async (uid, from, known) => {
  // Without an id the path would be a whole list.
  if (!uid || !/^\w+(\/[^/]+)*\/[^/\s]+$/.test(from)) throw new Error('Nothing to delete at this path');
  const data = await readRecord(uid, from).catch((error) => {
    if (known) return known;
    throw error;
  });
  if (data === null) return; // deleted already, on another phone
  const id = from.split('/').pop();
  await update(ref(realtimeDb, `users/${uid}`), {
    [from]: null,
    [`trash/${id}`]: { from, data, deletedAt: new Date().toISOString() },
  });
};

/** What was deleted, newest first: [{ id, from, data, deletedAt }] */
export const getTrash = async (uid) => {
  const items = (await get(ref(realtimeDb, `users/${uid}/trash`))).val() || {};
  return Object.entries(items)
    .filter(([, item]) => item && item.from && item.data)
    .map(([id, item]) => ({ ...item, id }))
    .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
};

export const restoreFromTrash = async (uid, id) => {
  const place = ref(realtimeDb, `users/${uid}/trash/${id}`);
  const item = (await get(place)).val();
  if (!item) return; // put back already
  // If something is there again, for example from the phone widget, it is newer and stays.
  await runTransaction(ref(realtimeDb, `users/${uid}/${item.from}`), (current) => (current === null ? item.data : undefined), { applyLocally: false });
  await remove(place);
};
