import { ref, get, update, remove, runTransaction } from 'firebase/database';
import { realtimeDb } from './config';
import { lastSeen, saveSafely, waitingAt } from './outbox';

// Deleted expenses, to-dos, weights and measurements wait in users/{uid}/trash, so that they can be put back.
//   trash/{id} = { from: 'transactions/12_2026/{id}', data, deletedAt }
// The delete and the copy are one update: there is never a moment in which the record is in neither place.

/** @param {string} from Path below the account, ending in the id of the record */
export const moveToTrash = async (uid, from) => {
  // Without an id the path would be a whole list.
  if (!uid || !/^\w+(\/[^/\s]+)*\/[^/\s]+$/.test(from)) throw new Error('Nothing to delete at this path');
  const id = from.split('/').pop();
  const list = from.slice(0, -id.length - 1);
  // As the person saw it, so that a delete works at once and without internet too.
  const data = lastSeen(uid, list)?.value?.[id] ?? (await get(ref(realtimeDb, `users/${uid}/${from}`))).val();
  if (data === null) return; // deleted already, on another phone
  const also = { [`trash/${id}`]: { from, data, deletedAt: new Date().toISOString() } };
  await saveSafely(uid, from, { to: null, also }, () => update(ref(realtimeDb, `users/${uid}`), { [from]: null, ...also }));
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
  const waiting = waitingAt(uid, `trash/${id}`);
  if (waiting) { // the delete is not confirmed yet: the undo goes after it, and waits in its place
    const also = { [`trash/${id}`]: null };
    await saveSafely(uid, waiting.from, { to: waiting.data, also, isNew: true }, () => update(ref(realtimeDb, `users/${uid}`), { [waiting.from]: waiting.data, ...also }));
    return;
  }
  const place = ref(realtimeDb, `users/${uid}/trash/${id}`);
  const item = (await get(place)).val();
  if (!item) return; // put back already
  // If something is there again, for example from the phone widget, it is newer and stays.
  await runTransaction(ref(realtimeDb, `users/${uid}/${item.from}`), (current) => (current === null ? item.data : undefined), { applyLocally: false });
  await remove(place);
};
