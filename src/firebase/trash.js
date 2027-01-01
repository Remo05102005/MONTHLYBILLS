import { ref, update, remove, runTransaction } from 'firebase/database';
import { realtimeDb } from './config';
import { confirmed, lastSeen, saveSafely, waitingAt } from './outbox';
import { isOnBackup, readValue } from './standby';

// Deleted expenses, overall notes, to-dos, weights and measurements wait in users/{uid}/trash, so that they can be put back.
//   trash/{id} = { from: 'transactions/12_2026/{id}', data, deletedAt }
// The delete and the copy are one update: there is never a moment in which the record is in neither place.

const deletedNow = new Map(); // what this visit deleted, so that Undo does not have to ask the database for it

/**
 * @param {string} from Path below the account, ending in the id of the record
 * @param {Function} [onKept] Called once the delete is safe on this phone
 */
export const moveToTrash = async (uid, from, onKept) => {
  // Without an id the path would be a whole list.
  if (!uid || !/^\w+(\/[^/\s]+)*\/[^/\s]+$/.test(from)) throw new Error('Nothing to delete at this path');
  const id = from.split('/').pop();
  const list = from.slice(0, -id.length - 1);
  // As the person saw it, so that a delete works at once and without internet too.
  const data = lastSeen(uid, list)?.value?.[id] ?? (await readValue(`users/${uid}/${from}`));
  if (data === null) return; // deleted already, on another phone
  const also = { [`trash/${id}`]: { from, data, deletedAt: new Date().toISOString() } };
  deletedNow.set(`${uid}/${id}`, { from, data });
  await saveSafely(uid, from, { to: null, also, onKept }, () => update(ref(realtimeDb, `users/${uid}`), { [from]: null, ...also }));
};

/** What was deleted, newest first: [{ id, from, data, deletedAt }] */
export const getTrash = async (uid) => {
  const items = (await readValue(`users/${uid}/trash`)) || {};
  return Object.entries(items)
    .filter(([, item]) => item && item.from && item.data)
    .map(([id, item]) => ({ ...item, id }))
    .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
};

/** Puts it back, unless something is there again, for example from the phone widget: that is newer and stays. Returns what is there. */
const putBack = async (uid, id, { from, data }) => {
  const { snapshot } = await runTransaction(ref(realtimeDb, `users/${uid}/${from}`), (current) => (current === null ? data : undefined), { applyLocally: false });
  await remove(ref(realtimeDb, `users/${uid}/trash/${id}`));
  return snapshot.val();
};

export const restoreFromTrash = async (uid, id, onKept) => {
  const waiting = waitingAt(uid, `trash/${id}`);
  if (waiting) { // the delete is not confirmed yet: the undo goes after it, and waits in its place
    const also = { [`trash/${id}`]: null };
    await saveSafely(uid, waiting.from, { to: waiting.data, also, isNew: true, onKept }, () => update(ref(realtimeDb, `users/${uid}`), { [waiting.from]: waiting.data, ...also }));
    return;
  }
  const item = await readValue(`users/${uid}/trash/${id}`);
  if (!item) return; // put back already
  if (isOnBackup(uid)) { // it waits on this phone, like every change meanwhile
    await saveSafely(uid, item.from, { to: item.data, also: { [`trash/${id}`]: null }, isNew: true, onKept }, () => putBack(uid, id, item));
    return;
  }
  const now = await putBack(uid, id, item);
  confirmed(uid, { [item.from]: now, [`trash/${id}`]: null });
};

/** Takes back a delete of this visit. It shows at once, and also works without internet. */
export const undoDelete = async (uid, id, onKept) => {
  const item = deletedNow.get(`${uid}/${id}`);
  if (!item || waitingAt(uid, `trash/${id}`)) {
    await restoreFromTrash(uid, id, onKept);
    return;
  }
  const change = { to: item.data, also: { [`trash/${id}`]: null }, isNew: true, onKept };
  await saveSafely(uid, item.from, change, () => putBack(uid, id, item));
};
