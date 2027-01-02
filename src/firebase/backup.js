import { onValue, ref } from 'firebase/database';
import { auth, realtimeDb } from './config';
import { allWaiting, sendKept, sendWaiting } from './outbox';
import { remember } from './savedCopy';
import { backupInfo, inCopy, isOnBackup, listenToSigns, setBackupInfo, setCopy, trustMain } from './standby';
import { syncWidgets } from './widget';
import { tellPhone } from '../utils/androidApp';
import { serverAddress } from '../utils/serverAddress';
import { withTimeLimit } from '../utils/withTimeLimit';

// Keeps the backup up to date and switches to it: docs/backup.md. It loads after the first screen, and saving never
// waits for it. The backup server (netlify/functions/backup.mjs) does the work: it reads the main database itself.
//
// The app goes on the backup only when two sides agree: this phone gets no answer from the main database, and the
// server gets none either. Without internet the server cannot be asked, so then nothing changes.

const SECOND = 1000;
const AFTER_CHANGE = 4 * SECOND; // several changes in a row are one question
const ROUTINE = 10 * 60 * SECOND;
const SILENT = 8 * SECOND; // so long without a connection is no short break
const AGAIN = [60, 120, 300]; // seconds until the next look while the main database does not answer this phone
const ON_BACKUP = 45 * SECOND;
const MONTHS = 14; // as many as savedCopy.js keeps

const deviceName = () => {
  const make = () => [...crypto.getRandomValues(new Uint8Array(10))].map((n) => n.toString(16).padStart(2, '0')).join('');
  try {
    const saved = localStorage.getItem('deviceName') || make();
    localStorage.setItem('deviceName', saved);
    return saved;
  } catch {
    return make();
  }
};
const device = deviceName();

/** Asks the backup server. Undefined without an answer. */
const ask = async (uid, what, body = {}, options = {}) => {
  const user = auth.currentUser;
  if (user?.uid !== uid) return undefined;
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), 50 * SECOND);
  try {
    const token = await withTimeLimit(user.getIdToken(), 6).catch(() => null);
    const { pass } = backupInfo(uid);
    if (!token && !pass) return undefined;
    const response = await fetch(`${serverAddress()}/api/backup`, {
      method: 'POST',
      // The pass counts only while Firebase cannot sign anybody in.
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : { 'X-Pass': pass }) },
      body: JSON.stringify({ do: what, device, ...body }),
      signal: control.signal,
      ...options,
    });
    if (response.status === 404) trustMain(uid); // a website without the backup server: only Firebase counts there
    if (!response.ok || auth.currentUser?.uid !== uid) return undefined;
    return await response.json();
  } catch {
    return undefined; // no internet, or a website without the backup server
  } finally {
    clearTimeout(timer);
  }
};

const learnFrom = (uid, answer, more) => setBackupInfo(uid, {
  at: answer.copiedAt, entries: answer.entries, lost: answer.lost, ...(answer.pass && { pass: answer.pass }), ...more,
});

/** Tells the open pages to load again. */
const reload = () => window.dispatchEvent(new Event('database-changed'));

const timeOfMonth = (name) => { const [month, year] = name.split('_'); return `${year}${month}`; };

/** The lists of the backup also go to this phone's own copy, so that the app starts with them the next time. */
const keepOnPhone = (uid) => {
  const all = (path) => inCopy(uid, path).value;
  Object.keys(all('transactions') || {}).sort((a, b) => timeOfMonth(a).localeCompare(timeOfMonth(b))).slice(-MONTHS)
    .forEach((month) => remember(uid, `transactions/${month}`, all(`transactions/${month}`)));
  ['notes', 'todos', 'weights', 'measurements', 'daily', 'settings'].forEach((list) => remember(uid, list, all(list)));
  Object.keys(all('customSubcategories') || {}).forEach((category) => remember(uid, `customSubcategories/${category}`, all(`customSubcategories/${category}`)));
};

/** Starts watching for this account. Returns what ends it. */
export const startBackup = (uid) => {
  let isOver = false;
  let isConnected = false;
  let isRefused = false; // the main database answers, but refuses this person
  let isEmpty = false; // a full list was empty suddenly
  let isSilent = false; // no connection for some time
  let tries = 0;
  let lastLook = 0;
  let version;
  let running = null;
  let isHeard = false; // whether the backup server answered the last look
  const timers = {};
  const later = (name, time, work) => {
    clearTimeout(timers[name]);
    timers[name] = setTimeout(() => { if (!isOver) work(); }, time);
  };
  const isHere = () => document.visibilityState !== 'hidden' && navigator.onLine !== false;

  /** Sends what phones saved on the backup. Each change is sent once, whichever phone does it. */
  const sendKeptChanges = async (waiting) => {
    const all = waiting.flatMap((its) => Object.entries(its.list).map(([path, { mark }]) => ({ ...its, path, mark })));
    const number = ({ mark }) => mark.split('-').map(Number);
    all.sort((a, b) => number(a)[0] - number(b)[0] || number(a)[1] - number(b)[1]);
    const sent = {};
    for (const { device: from, list, path, mark } of all) {
      if (await sendKept(uid, path, list)) (sent[from] ||= []).push(mark);
    }
    if (Object.keys(sent).length) await ask(uid, 'sent', { sent });
  };

  const goOnBackup = async (reason) => {
    const answer = await ask(uid, 'copy', { waiting: allWaiting(uid) });
    if (!answer?.data || answer.main === 'ok' || isOver) return;
    version = answer.version;
    setCopy(uid, answer.data);
    learnFrom(uid, answer, { on: true, reason, since: isOnBackup(uid) ? backupInfo(uid).since : Date.now(), isNew: true });
    keepOnPhone(uid);
    reload();
  };

  const goBack = async (answer) => {
    // Still on the backup, so that nobody sees the time in between.
    await withTimeLimit(sendKeptChanges(answer.waiting || []).then(() => sendWaiting(uid, true)), 40);
    if (isOver) return;
    const { reason, since } = backupInfo(uid);
    trustMain(uid);
    learnFrom(uid, answer, { on: false, reason: null, since: null, past: { reason, since, until: Date.now() }, isNew: true });
    isSilent = false;
    isEmpty = false;
    isRefused = false;
    version = undefined;
    reload();
    later('change', AFTER_CHANGE, look);
  };

  /** On the backup: gives it what is new here, gets what is new there, and asks for the main database. */
  const lookFromBackup = async () => {
    const answer = await ask(uid, 'copy', { waiting: allWaiting(uid), have: version });
    isHeard = !!answer;
    if (!answer || isOver) return;
    if (answer.main === 'ok' && isConnected) {
      await goBack(answer);
      return;
    }
    if (answer.data) {
      version = answer.version;
      setCopy(uid, answer.data);
      keepOnPhone(uid);
    }
    learnFrom(uid, answer, answer.main === 'ok' ? {} : { reason: answer.main });
    if (answer.data) reload();
  };

  const lookFromMain = async () => {
    const { paths = [], at } = backupInfo(uid);
    const answer = await ask(uid, 'check', { paths, full: !at || paths.length >= 200 || isEmpty });
    isHeard = !!answer;
    if (!answer || isOver) return;
    lastLook = Date.now();
    const isAway = answer.main === 'down' && (isSilent || isRefused);
    if (answer.main === 'damaged' || isAway) {
      await goOnBackup(answer.main);
      return;
    }
    if (answer.main !== 'ok') return;
    // What changed while the server was looking is for the next time.
    learnFrom(uid, answer, { paths: (backupInfo(uid).paths || []).filter((path) => !paths.includes(path)) });
    isRefused = false;
    if (isEmpty) { // the account is really so
      isEmpty = false;
      trustMain(uid);
      setBackupInfo(uid, {});
      reload();
    }
    if (answer.waiting && isConnected) await sendKeptChanges(answer.waiting).then(reload);
  };

  const look = () => {
    running ||= (isOnBackup(uid) ? lookFromBackup() : lookFromMain())
      .catch((error) => console.error('The backup could not be asked:', error?.message))
      .finally(() => {
        running = null;
        if (isOver) return;
        if (isHeard || isHere()) {
          const { on, reason, lost } = backupInfo(uid);
          tellPhone({ kind: 'backup', works: isHeard, on: !!on, reason: reason || '', lost: lost || 0 });
        }
        if (isOnBackup(uid)) later('again', ON_BACKUP, lookIfHere);
      });
    return running;
  };
  const lookIfHere = () => { if (isHere()) look(); }; // else when the person returns

  const watchSilence = () => {
    clearTimeout(timers.silence);
    if (isConnected || isOnBackup(uid)) return;
    later('silence', tries ? AGAIN[Math.min(tries, AGAIN.length) - 1] * SECOND : SILENT, () => {
      if (!isHere()) return;
      isSilent = true;
      tries += 1;
      look().then(watchSilence);
    });
  };

  const stopListening = onValue(ref(realtimeDb, '.info/connected'), (snapshot) => {
    isConnected = snapshot.val() === true;
    if (isConnected) { isSilent = false; tries = 0; }
    watchSilence();
    if (isConnected && isOnBackup(uid)) later('again', SECOND, lookIfHere);
  });

  const stopSigns = listenToSigns((kind, who) => {
    if (who !== uid) return;
    if (kind === 'refused') isRefused = true;
    if (kind === 'empty') isEmpty = true;
    later('change', { changed: AFTER_CHANGE, waiting: 500 }[kind] ?? 0, () => {
      if (kind !== 'waiting') look();
      else ask(uid, 'keep', { waiting: allWaiting(uid) }); // and again with every look
    });
  });

  const onVisible = () => {
    if (document.visibilityState === 'hidden') {
      // The last moment: the phone may close the app now.
      const { paths = [], at } = backupInfo(uid);
      if (at && paths.length && !isOnBackup(uid) && !running) {
        ask(uid, 'check', { paths }, { keepalive: true }).then((answer) => {
          if (answer?.main === 'ok') learnFrom(uid, answer, { paths: (backupInfo(uid).paths || []).filter((path) => !paths.includes(path)) });
        });
      }
      return;
    }
    tries = 0;
    watchSilence();
    if (isOnBackup(uid) || Date.now() - lastLook > ROUTINE) later('again', SECOND, lookIfHere);
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onVisible);

  look();
  return () => {
    isOver = true;
    Object.values(timers).forEach(clearTimeout);
    stopListening();
    stopSigns();
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onVisible);
  };
};

const decide = async (uid, what) => {
  const answer = await ask(uid, what);
  if (answer?.main !== 'ok') throw new Error('The main database could not be changed');
  window.dispatchEvent(new Event('online')); // startBackup looks again, and goes back to the main database
  if (what === 'restore') syncWidgets(uid);
};
/** Puts everything that the main database has lost back into it. What it has is not changed. */
export const putLostBack = (uid) => decide(uid, 'restore');
/** The entries were removed on purpose: the copy follows. The server keeps the copy of before. */
export const acceptLoss = (uid) => decide(uid, 'accept');
