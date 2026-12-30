import { 
  ref, 
  set, 
  get, 
  update, 
  remove, 
  push, 
  query,
  orderByChild,
  onValue
} from 'firebase/database';
import { realtimeDb } from './config';
import { lastSeen, learn, saveSafely, watchWaiting } from './outbox';

// Records that wait on the phone when there is no internet, and lists that are shown without it.
const KEPT_RECORD = /^users\/([^/]+)\/((?:todos|weights|measurements|daily)\/[^/]+|settings)$/;
const KEPT_LIST = /^users\/([^/]+)\/(todos|weights|measurements|daily|settings)$/;

const save = (path, change, send) => {
  const [, uid, record] = KEPT_RECORD.exec(path) || [];
  return record ? saveSafely(uid, record, change, send) : send();
};

// Create or update a record
export const saveData = async (path, data) => {
  try {
    const reference = ref(realtimeDb, path);
    await set(reference, data);
    return true;
  } catch (error) {
    console.error('Error saving data:', error);
    throw error;
  }
};

// Get a single record
export const getData = async (path) => {
  try {
    const reference = ref(realtimeDb, path);
    const snapshot = await get(reference);
    return snapshot.exists() ? snapshot.val() : null;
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
    return true;
  } catch (error) {
    console.error('Error updating data:', error);
    throw error;
  }
};

// Delete a record
export const deleteData = async (path) => {
  try {
    // An empty id at the end would delete the whole list that it belongs to.
    if (!path || /\/\s*$|\/\//.test(path)) throw new Error('Nothing to delete at this path');
    const reference = ref(realtimeDb, path);
    await save(path, { to: null }, () => remove(reference));
    return true;
  } catch (error) {
    console.error('Error deleting data:', error);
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
  const stopListening = onValue(reference, (snapshot) => {
    hasAnswer = true;
    callback(learn(uid, list, snapshot.val()));
  });
  if (!hasAnswer) showLastSeen();
  const stopWatching = watchWaiting(showLastSeen);
  return () => { stopListening(); stopWatching(); };
};

// Query data with ordering
export const queryData = async (path, orderBy, limitToFirst = null) => {
  try {
    const reference = ref(realtimeDb, path);
    const queryRef = query(reference, orderByChild(orderBy));
    const snapshot = await get(queryRef);
    return snapshot.exists() ? snapshot.val() : null;
  } catch (error) {
    console.error('Error querying data:', error);
    throw error;
  }
}; 