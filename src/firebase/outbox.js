import { ref, get, update } from 'firebase/database';
import { auth, realtimeDb } from './config';
import { forgetSaved, remember, seen } from './savedCopy';
import { sameRecord } from '../utils/sameRecord';

// Without internet Firebase keeps a change only until the page is closed. So a copy waits on the phone until the
// database has confirmed it, and the next visit sends it.
//
// The copies lie in localStorage, one list for each account: { [path]: { from, to, also, mark } }
//   path   the record inside users/{uid}, such as "todos/-Oa1" or "transactions/12_2026/-Oa2"
//   from   everything the record can be in the database when nobody else changed it: what it was before, and each
//          version made here since. Is it something else by now, then that is newer, and it stays.
//   to     what it becomes. null deletes it.
//   also   other paths that change in the same step, such as the old month of an expense that moved
// Sent twice, a change is still there once.

const listName = (uid) => `waiting:${uid}`;
const oldListName = (uid) => `waitingExpenses:${uid}`; // until 2026-12-30, for new expenses only

const parse = (name) => {
  try {
    const list = JSON.parse(localStorage.getItem(name));
    return list && typeof list === 'object' ? list : {};
  } catch {
    return {};
  }
};

const read = (uid) => {
  const old = parse(oldListName(uid));
  const moved = Object.entries(old).map(([path, to]) => [`transactions/${path}`, { from: [null], to, mark: 'old' }]);
  return { ...Object.fromEntries(moved), ...parse(listName(uid)) };
};

const write = (uid, list) => {
  const store = () => {
    if (Object.keys(list).length) localStorage.setItem(listName(uid), JSON.stringify(list));
    else localStorage.removeItem(listName(uid));
    localStorage.removeItem(oldListName(uid)); // only now: everything in it is in the new list
  };
  try {
    store();
  } catch {
    forgetSaved(); // what is not sent yet is worth more than a copy of what is
    try { store(); } catch { /* Storage is switched off: saving then works as it does without this file. */ }
  }
};

const watchers = new Set();
const tell = (news) => [...watchers].forEach((watcher) => watcher(news));

/** Calls back after every change here. After sending from an earlier visit with { sent, refused }. */
export const watchWaiting = (watcher) => {
  watchers.add(watcher);
  return () => { watchers.delete(watcher); };
};

export const isAnyWaiting = (uid) => Object.keys(read(uid)).length > 0;

/** What a waiting change puts at this other path, such as the copy in the trash. Undefined if none does. */
export const waitingAt = (uid, path) => Object.values(read(uid)).map(({ also }) => also?.[path]).find(Boolean);

// ---- What the person sees: the database's list, with the waiting changes in it ----

const fits = (from, value) => from.some((version) => sameRecord(version, value));

const isLater = (a, b) => {
  const [time, count] = a.split('-').map(Number);
  const [otherTime, otherCount] = b.split('-').map(Number);
  return time > otherTime || (time === otherTime && count > otherCount);
};

/** An expense that moved to another month and back changed once more there: that later change says it all. */
const isOvertaken = (waiting, path, mark) => {
  const own = waiting[path];
  return !!own && isLater(own.mark, mark) && fits(own.from, null);
};

/** `list` is a path such as "todos", "settings" or "transactions/12_2026", and `value` what the database has there. */
export const withWaiting = (uid, list, value) => {
  let result = value;
  const put = (path, to, isExpected) => {
    if (path === list) {
      if (isExpected(result)) result = to;
    } else if (path.startsWith(`${list}/`)) {
      const id = path.slice(list.length + 1);
      if (id.includes('/') || !isExpected(result?.[id])) return;
      const { [id]: _, ...others } = result || {};
      result = to === null ? others : { ...others, [id]: to };
    }
  };
  const waiting = read(uid);
  Object.entries(waiting).forEach(([path, { from, to, also, mark }]) => {
    put(path, to, (current) => fits(from, current));
    Object.entries(also || {}).forEach(([other, its]) => !isOvertaken(waiting, other, mark) && put(other, its, (current) => its === null || current == null));
  });
  return result;
};

/** The database has answered: `value` is what it has at `list`. Returns it with the waiting changes in it. */
export const learn = (uid, list, value) => {
  if (auth.currentUser?.uid === uid) remember(uid, list, value); // not after a logout
  return withWaiting(uid, list, value);
};

/** A list as the person last saw it: { value }. Undefined if this phone knows nothing of it. */
export const lastSeen = (uid, list) => {
  const copy = seen(uid, list);
  const value = withWaiting(uid, list, copy ? copy.value : null);
  return copy || value !== null ? { value } : undefined;
};

const listOf = (path) => path.split('/').slice(0, -1).join('/');
const idOf = (path) => path.split('/').pop();

/** One record as the person last saw it. null if there was none, undefined if this phone does not know. */
const recordBefore = (uid, path) => {
  const whole = lastSeen(uid, path); // the settings are one record, and no list
  if (whole) return whole.value;
  const list = listOf(path);
  const record = list && lastSeen(uid, list)?.value?.[idOf(path)];
  return record ?? (list && seen(uid, list) ? null : undefined);
};

/** The saved copy learns what the database has confirmed. */
const confirm = (uid, changes) => Object.entries(changes).forEach(([path, to]) => {
  if (seen(uid, path)) remember(uid, path, to);
  const list = listOf(path);
  const copy = list && seen(uid, list);
  if (!copy) return;
  const { [idOf(path)]: _, ...others } = copy.value || {};
  remember(uid, list, to === null ? others : { ...others, [idOf(path)]: to });
});

// ---- Saving ----

const sending = new Map(); // how many saves of this visit are on their way, for each path
const begin = (name) => sending.set(name, (sending.get(name) || 0) + 1);
const end = (name) => (sending.get(name) > 1 ? sending.set(name, sending.get(name) - 1) : sending.delete(name));
let marks = 0;

const keep = (uid, path, { from, to, also }) => {
  const list = read(uid);
  const earlier = list[path];
  const versions = earlier ? [...earlier.from, earlier.to] : [from];
  const mark = `${Date.now()}-${marks += 1}`;
  write(uid, { ...list, [path]: { from: versions, to, ...(also && { also }), mark } });
  tell();
  return mark;
};

/** Not if the record was changed once more since: that later change still waits. */
const drop = (uid, path, mark) => {
  const { [path]: item, ...others } = read(uid);
  if (item && item.mark === mark) write(uid, others);
};

/**
 * Runs `save`, and keeps the change on the phone until it is done.
 * change: { to, also, isNew }, or { changes } for some fields of a record. null deletes.
 * onKept is called as soon as the change is safe on the phone. From then on nobody has to wait for the internet.
 */
export const saveSafely = async (uid, path, { to, changes, also, isNew, onKept }, save) => {
  const from = isNew ? null : recordBefore(uid, path);
  // Never seen on this phone: it could not be told apart from a newer one, so nothing is kept.
  if (from === undefined) return save();
  const next = changes ? { ...from, ...changes } : to;
  // The database may not have the record yet that an earlier visit made. Then some fields of it are not enough.
  const isEarlierWaiting = path in read(uid);
  const name = `${uid}/${path}`;
  const mark = keep(uid, path, { from, to: next, also });
  begin(name);
  if (read(uid)[path]?.mark === mark) onKept?.(); // not if the phone's storage is full or switched off
  try {
    await (isEarlierWaiting ? update(ref(realtimeDb, `users/${uid}`), { [path]: next, ...also }) : save());
  } catch (error) {
    // Refused: the person is told and still has the form. After a logout nobody is told, so the copy stays.
    if (auth.currentUser?.uid === uid) {
      drop(uid, path, mark);
      tell();
    }
    throw error;
  } finally {
    end(name);
  }
  if (auth.currentUser?.uid === uid) confirm(uid, { [path]: next, ...also });
  drop(uid, path, mark);
  tell();
  return undefined;
};

const valueAt = async (uid, path) => (await get(ref(realtimeDb, `users/${uid}/${path}`))).val();

const sendOne = async (uid, path, waiting) => {
  const { from, to, also, mark } = waiting[path];
  const name = `${uid}/${path}`;
  if (sending.has(name)) return null;
  begin(name);
  try {
    const current = await valueAt(uid, path);
    const step = { [path]: to };
    let isMissing = !sameRecord(current, to);
    for (const [other, its] of Object.entries(also || {})) {
      // What is there already has arrived before, and may have been changed since.
      if (isOvertaken(waiting, other, mark)) continue;
      if (its === null) step[other] = null;
      else if ((await valueAt(uid, other)) === null) {
        step[other] = its;
        isMissing = true;
      }
    }
    // The answers can take until the internet is back. Changed or sent meanwhile, this version is no longer wanted.
    if (auth.currentUser?.uid !== uid || read(uid)[path]?.mark !== mark) return null;
    const isExpected = fits(from, current);
    if (isMissing && isExpected) {
      await update(ref(realtimeDb, `users/${uid}`), step);
      confirm(uid, step);
    }
    drop(uid, path, mark);
    if (!isMissing) return null;
    return isExpected ? 'sent' : 'refused';
  } catch (error) {
    console.error('A waiting change could not be sent yet:', error);
    return null;
  } finally {
    end(name);
  }
};

const busy = new Set();

/** Sends what an earlier visit could not, in the same order. Waits for the internet and never throws. */
export const sendWaiting = async (uid) => {
  const news = { sent: 0, refused: 0 };
  if (busy.has(uid)) return news;
  busy.add(uid);
  try {
    const waiting = read(uid);
    for (const path of Object.keys(waiting)) {
      const result = await sendOne(uid, path, waiting);
      if (result) news[result] += 1;
    }
  } finally {
    busy.delete(uid);
  }
  if (news.sent || news.refused) tell(news);
  return news;
};
