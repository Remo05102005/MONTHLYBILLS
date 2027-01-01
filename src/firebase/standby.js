import { ref, get } from 'firebase/database';
import { realtimeDb } from './config';

// Which database the app uses: the main one (Firebase), or the backup on another server when that one is away.
// This file only knows the state and answers reads from it. Finding out and switching: backup.js, docs/backup.md
//
// On the phone, for each account: `backup:{uid}` = {
//   on, reason, since   the app is on the backup since then. 'down': no answer. 'damaged': entries are missing there
//   at, entries         the last copy, and how many entries are in it
//   lost                how many entries the main database has lost
//   paths               what changed since the last copy
//   pass                lets this phone reach the copy when Firebase cannot sign anybody in
//   past, isNew         the last time on the backup { reason, since, until }, and whether the person has seen the notice
// }

const nameOf = (uid) => `backup:${uid}`;
const NONE = {};
const memory = new Map(); // what lies on the phone, read once
let copy = null; // { uid, data }: the account as the backup has it
const watchers = new Set();

/** Calls back after every change of the state. The same object as long as nothing changed. */
export const watchBackup = (watcher) => {
  watchers.add(watcher);
  return () => { watchers.delete(watcher); };
};

export const backupInfo = (uid) => {
  if (!memory.has(uid)) {
    let info = null;
    try { info = JSON.parse(localStorage.getItem(nameOf(uid))); } catch { /* switched off, or broken */ }
    memory.set(uid, info && typeof info === 'object' ? info : NONE);
  }
  return memory.get(uid);
};

export const setBackupInfo = (uid, changes) => {
  const info = { ...backupInfo(uid), ...changes };
  memory.set(uid, info);
  try { localStorage.setItem(nameOf(uid), JSON.stringify(info)); } catch { /* full or switched off: then for this visit */ }
  [...watchers].forEach((watcher) => watcher());
};

/** At logout. */
export const forgetBackup = () => {
  memory.clear();
  copy = null;
  try { Object.keys(localStorage).filter((name) => name.startsWith('backup:')).forEach((name) => localStorage.removeItem(name)); } catch { /* switched off */ }
};

export const isOnBackup = (uid) => !!backupInfo(uid).on;

/** The account's data from the backup server. Before setBackupInfo, so that it is there when the others hear of it. */
export const setCopy = (uid, data) => { copy = { uid, data }; };

/** What the copy has at this path below the account: { value }. Undefined while there is no copy on this phone. */
export const inCopy = (uid, path) => (copy?.uid === uid
  ? { value: path.split('/').reduce((value, part) => (value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, part) ? value[part] : null), copy.data) }
  : undefined);

/** Ends when `test` is true. Call stop when nobody waits for it any more. */
const waitUntil = (test) => {
  let stop = () => {};
  const done = new Promise((resolve) => {
    if (test()) { resolve(); return; }
    stop = watchBackup(() => { if (test()) { stop(); resolve(); } });
  });
  return { done, stop: () => stop() };
};

/** Work with the main database that may never be answered: ends with true if the app goes on the backup meanwhile. */
export const orBackup = async (uid, work) => {
  const { done, stop } = waitUntil(() => isOnBackup(uid));
  try {
    return await Promise.race([work.then(() => false), done.then(() => true)]);
  } finally {
    stop();
  }
};

// ---- Signs that something is wrong, for backup.js ----

let onSign = null;
/** backup.js listens here. `kind`: 'changed', 'waiting', 'refused' or 'empty'. */
export const listenToSigns = (listener) => {
  onSign = listener;
  return () => { if (onSign === listener) onSign = null; };
};
export const sign = (kind, uid) => onSign?.(kind, uid);

/** These records changed in the main database, so the copy has to follow. Kept on the phone until it has. */
export const noteChanged = (uid, paths) => {
  setBackupInfo(uid, { paths: [...new Set([...(backupInfo(uid).paths || []), ...paths])].slice(-200) });
  sign('changed', uid);
};

const trusted = new Map(); // until when a main database that has become empty is believed
export const trustMain = (uid) => trusted.set(uid, Date.now() + 10 * 60 * 1000);

const MANY = 5;
const count = (value) => (value && typeof value === 'object' ? Object.keys(value).length : 0);
/** A list that was full the last time and is empty now. Before that is believed, the copy is asked. */
export const isSuspicious = (uid, before, now) => {
  if (isOnBackup(uid) || count(now) || count(before) < MANY || trusted.get(uid) > Date.now()) return false;
  sign('empty', uid);
  return true;
};

/** Reads `users/{uid}/...` from the database that is in use. Without internet it waits, as Firebase does. */
export const readValue = async (path) => {
  const [root, uid, ...rest] = path.split('/');
  const isOwn = root === 'users' && rest.length > 0;
  const fromMain = async () => (await get(ref(realtimeDb, path))).val();
  if (!isOwn) return fromMain();
  for (;;) {
    if (!isOnBackup(uid)) {
      let answer;
      const work = fromMain().then((value) => { answer = { value }; }, (error) => {
        sign('refused', uid);
        throw error;
      });
      const isSwitched = await orBackup(uid, work);
      if (!isSwitched && !isOnBackup(uid)) return answer.value;
    }
    const { done } = waitUntil(() => !isOnBackup(uid) || copy?.uid === uid);
    await done;
    if (isOnBackup(uid)) return inCopy(uid, rest.join('/')).value;
  }
};
