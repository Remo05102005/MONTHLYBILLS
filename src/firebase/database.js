import { ref, set, update, push, onValue } from 'firebase/database';
import { realtimeDb } from './config';
import { lastSeen, learn, saveSafely, watchWaiting } from './outbox';
import { inCopy, isOnBackup, noteChanged, readValue, sign, watchBackup } from './standby';

// Records that wait on the phone when there is no internet, and lists that are shown without it.
const KEPT_RECORD = /^users\/([^/]+)\/((?:todos|weights|measurements|daily|notes)\/[^/]+|settings)$/;
const KEPT_LIST = /^users\/([^/]+)\/(todos|weights|measurements|daily|notes|settings)$/;

const save = (path, change, send) => {
  const [, uid, record] = KEPT_RECORD.exec(path) || [];
  return record ? saveSafely(uid, record, change, send) : send();
};
const OWN = /^users\/([^/]+)(?:\/(.+))?$/;

// Get a single record
export const getData = async (path) => {
  try {
    return (await readValue(path)) ?? null;
  } catch (error) {
    console.error('Error getting data:', error);
    throw error;
  }
};

// Update specific fields
export const updateData = async (path, data) => {
  try {
    const reference = ref(realtimeDb, path);
    await save(path, { changes: data }, () => update(reference, data));
    const [, uid, own] = OWN.exec(path) || [];
    if (uid && !KEPT_RECORD.test(path)) noteChanged(uid, Object.keys(data).map((name) => (own ? `${own}/${name}` : name)));
    return true;
  } catch (error) {
    console.error('Error updating data:', error);
    throw error;
  }
};

// Add a new record with auto-generated key
export const addData = async (path, data) => {
  try {
    const reference = ref(realtimeDb, path);
    const newRef = push(reference);
    await save(`${path}/${newRef.key}`, { to: data, isNew: true }, () => set(newRef, data));
    return newRef.key;
  } catch (error) {
    console.error('Error adding data:', error);
    throw error;
  }
};

// Listen to real-time updates. The lists above come at once as they were last seen, and then from the database.
export const subscribeToData = (path, callback) => {
  const reference = ref(realtimeDb, path);
  const [, uid, list] = KEPT_LIST.exec(path) || [];
  // onValue returns an unsubscribe function scoped to just this listener.
  // Using off(reference) instead would detach every listener on this path,
  // including ones registered by other subscribers.
  if (!list) return onValue(reference, (snapshot) => callback(snapshot.val()));

  const showLastSeen = () => {
    const last = lastSeen(uid, list);
    if (last) callback(last.value);
  };
  let hasAnswer = false;
  let latest; // what the main database said last: { value }
  let isRefused = false;
  const listen = () => onValue(reference, (snapshot) => {
    latest = { value: snapshot.val() };
    if (isOnBackup(uid)) return;
    hasAnswer = true;
    callback(learn(uid, list, latest.value));
  }, () => {
    isRefused = true; // Firebase has ended this listener
    sign('refused', uid);
  });
  let stopListening = listen();
  if (!hasAnswer) showLastSeen();
  const stopWatching = watchWaiting(showLastSeen);

  // The app goes on the backup, or back. `source` is what the list on the screen came from.
  let source = null;
  const followSource = () => {
    const copy = isOnBackup(uid) ? inCopy(uid, list) : null;
    if (copy && copy.value !== source?.value) {
      source = copy;
      callback(learn(uid, list, copy.value));
    } else if (source && !isOnBackup(uid)) {
      source = null;
      if (isRefused) { isRefused = false; stopListening(); stopListening = listen(); }
      if (latest) callback(learn(uid, list, latest.value));
    }
  };
  const stopFollowing = watchBackup(followSource);
  followSource();
  return () => { stopListening(); stopWatching(); stopFollowing(); };
};
