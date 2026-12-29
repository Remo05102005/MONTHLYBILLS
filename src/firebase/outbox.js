import { ref, runTransaction } from 'firebase/database';
import { auth, realtimeDb } from './config';

// Without internet Firebase keeps a new expense only until the page is closed. So a copy waits on the phone
// until the database has confirmed it. Every expense has a fixed key: sent twice, it is still there once.
// The copy lies in localStorage: { "MM_YYYY/key": expense }, one list for each account.

const listName = (uid) => `waitingExpenses:${uid}`;

const read = (uid) => {
  try {
    const list = JSON.parse(localStorage.getItem(listName(uid)));
    return list && typeof list === 'object' ? list : {};
  } catch {
    return {};
  }
};

const write = (uid, list) => {
  try {
    if (Object.keys(list).length) localStorage.setItem(listName(uid), JSON.stringify(list));
    else localStorage.removeItem(listName(uid));
  } catch {
    // Storage is full or switched off: saving then works as it does without this file.
  }
};

const keep = (uid, path, expense) => write(uid, { ...read(uid), [path]: expense });

const drop = (uid, path) => {
  const { [path]: _, ...others } = read(uid);
  write(uid, others);
};

// Paths that are on their way now, so that nothing sends or drops them a second time.
const sending = new Set();

export const isAnyWaiting = (uid) => Object.keys(read(uid)).length > 0;

/** Runs `save`, and keeps a copy of the expense on the phone until it is done. */
export const saveSafely = async (uid, path, expense, save) => {
  const name = `${uid}/${path}`;
  keep(uid, path, expense);
  sending.add(name);
  try {
    await save();
  } catch (error) {
    // Refused: the person is told and still has the form. After a logout nobody is told, so the copy stays.
    if (auth.currentUser?.uid === uid) drop(uid, path);
    throw error;
  } finally {
    sending.delete(name);
  }
  drop(uid, path);
};

/** Sends what an earlier visit could not. Waits for the internet, never throws, and returns how many were sent. */
export const sendWaiting = async (uid) => {
  const results = await Promise.all(Object.entries(read(uid)).map(async ([path, expense]) => {
    const name = `${uid}/${path}`;
    if (sending.has(name)) return false;
    sending.add(name);
    try {
      // Only if it is not there yet: it may have arrived, and been edited since.
      const { committed } = await runTransaction(
        ref(realtimeDb, `users/${uid}/transactions/${path}`),
        (current) => (current === null ? expense : undefined),
        { applyLocally: false }
      );
      drop(uid, path);
      return committed;
    } catch (error) {
      console.error('A waiting expense could not be sent yet:', error);
      return false;
    } finally {
      sending.delete(name);
    }
  }));
  return results.filter(Boolean).length;
};
