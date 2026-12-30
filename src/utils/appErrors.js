import { onAuthStateChanged } from 'firebase/auth';
import { increment, ref, update } from 'firebase/database';
import { auth, realtimeDb } from '../firebase/config';

// Notes about crashes, so that they can be found and fixed: users/{uid}/appErrors/{key}.
// An error's own words can hold anything, an expense or a name too. So they are never kept: only the parts below that
// the browser and React always word the same, and the places in the app's own files, which the source maps resolve.
// A note waits in localStorage until the database has it. The same crash is one note with a count.

const LIST = 'waitingAppErrors';
const MOST = 10;

const KNOWN = new RegExp([
  'Cannot (read|set) properties of (undefined|null)',
  '(undefined|null) is not an object',
  'is not (a function|defined|iterable|a constructor)',
  "Can't find variable",
  'Cannot access .{1,20}? before initialization',
  'Cannot convert undefined or null to object',
  'Assignment to constant variable',
  'Minified React error #\\d{1,4}',
  'Loading (CSS )?chunk \\d{1,6} failed',
  'Failed to fetch|Load failed',
  'Invalid time value|Invalid array length',
  'Maximum call stack size exceeded',
  'is not valid JSON|in JSON at position|Unexpected end of JSON input',
].join('|'));

const hash = (text) => {
  let n = 5381;
  for (let i = 0; i < text.length; i += 1) n = ((n * 33) ^ text.charCodeAt(i)) >>> 0;
  return n.toString(36);
};

/** What may be kept of an error. */
export const describe = (error, path = window.location.pathname) => {
  const text = String(error?.message ?? '');
  const code = String(error?.code ?? '');
  const files = [...String(error?.stack ?? '').matchAll(/\/static\/js\/((?:main|bundle|\d{1,6})\.[\w.]{0,30}js:\d{1,7}:\d{1,7})/g)];
  const main = document.querySelector('script[src*="/static/js/main."]')?.src.match(/main\.\w{1,20}\.js$/)?.[0];
  const known = text.match(KNOWN)?.[0] || '';
  return {
    kind: /^[A-Z][A-Za-z]{0,30}Error$/.test(error?.name) ? error.name : 'Error',
    what: (/^[a-z]{1,20}\/[a-z-]{1,50}$/i.test(code) && code)
      || (known.startsWith('Cannot access') ? 'Cannot access a variable before initialization' : known)
      || 'other',
    where: files.slice(0, 6).map((match) => match[1]).join(' '),
    page: /^\/[a-z/-]{0,40}$/.test(path) ? path : 'other',
    app: main || 'unknown',
    browser: navigator.userAgent.match(/(Chrome|Firefox|Version)\/\d{1,4}/)?.[0] || 'other',
  };
};

const read = () => {
  try {
    const list = JSON.parse(localStorage.getItem(LIST));
    return list && typeof list === 'object' ? list : {};
  } catch {
    return {};
  }
};

const write = (list) => {
  try {
    if (Object.keys(list).length) localStorage.setItem(LIST, JSON.stringify(list));
    else localStorage.removeItem(LIST);
  } catch {
    // Storage is full or switched off: then there is no note.
  }
};

const sending = new Set();

/** Sends the waiting notes once someone is signed in. Never throws. */
export const sendErrors = async () => {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  await Promise.all(Object.entries(read()).map(async ([key, note]) => {
    if (sending.has(key)) return;
    sending.add(key);
    try {
      await update(ref(realtimeDb, `users/${uid}/appErrors/${key}`), { ...note, count: increment(1) });
      const { [key]: _, ...others } = read();
      write(others);
    } catch {
      // It stays for the next visit.
    } finally {
      sending.delete(key);
    }
  }));
};

const seen = new Set(); // one note for each crash and visit, however often it repeats

/** Never throws: it runs while something is already broken. */
export const recordError = (error) => {
  try {
    const note = describe(error);
    const key = hash([note.kind, note.what, note.where, note.page, note.app].join('|'));
    if (seen.has(key) || seen.size >= MOST) return;
    seen.add(key);
    const list = read();
    if (Object.keys(list).length < MOST) write({ ...list, [key]: { ...note, at: new Date().toISOString() } });
    sendErrors();
  } catch {
    // Nothing more to do.
  }
};

/** Errors outside of the pages' drawing, such as a button that fails. Only from the app's own files. */
export const watchErrors = () => {
  const own = (error) => String(error?.stack ?? '').includes('/static/js/');
  window.addEventListener('error', (event) => { if (own(event.error)) recordError(event.error); });
  window.addEventListener('unhandledrejection', (event) => { if (own(event.reason)) recordError(event.reason); });
  onAuthStateChanged(auth, sendErrors);
};

/** Everyone's notes, newest first. The database rules let only the admin read them. */
export const fetchErrors = async (currentUser, databaseUrl) => {
  const token = await currentUser.getIdToken();
  const load = async (path, extra = '') => {
    const response = await fetch(`${databaseUrl}/${path}.json?auth=${token}${extra}`);
    if (!response.ok) throw new Error(`Could not load the app errors (${response.status})`);
    return (await response.json()) || {};
  };
  const people = Object.keys(await load('users', '&shallow=true')); // only the ids, not everyone's data
  const lists = await Promise.all(people.map((uid) => load(`users/${uid}/appErrors`)));
  return lists.flatMap((list) => Object.values(list)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
};
