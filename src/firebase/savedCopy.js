// What the database last showed, kept on the phone: the app then starts with it, also without internet.
// Only for reading. What still has to be sent is in outbox.js, and that always goes first when storage is short.
// One entry for each list, such as `savedCopy:{uid}:todos` or `savedCopy:{uid}:transactions/12_2026`.

const PREFIX = 'savedCopy:';
const MONTHS_KEPT = 14; // the 12 months of a report, and two more: this month and the one before
const memory = new Map();

const nameOf = (uid, list) => `${PREFIX}${uid}:${list}`;
const storedNames = () => Object.keys(localStorage).filter((name) => name.startsWith(PREFIX));

/** What was seen last: { value }, where null means an empty list. Undefined if it was never seen. */
export const seen = (uid, list) => {
  const name = nameOf(uid, list);
  if (!memory.has(name)) {
    try {
      const text = localStorage.getItem(name);
      if (text) memory.set(name, JSON.parse(text));
    } catch {
      return undefined;
    }
  }
  return memory.get(name);
};

export const remember = (uid, list, value) => {
  const name = nameOf(uid, list);
  const copy = { value: value ?? null, at: Date.now() };
  memory.set(name, copy);
  try {
    localStorage.setItem(name, JSON.stringify(copy));
    if (!list.startsWith('transactions/')) return;
    const months = storedNames().filter((n) => n.startsWith(nameOf(uid, 'transactions/')));
    if (months.length <= MONTHS_KEPT) return;
    // The time stands at the end. A year of expenses is not read again just to find it.
    const age = (n) => Number(/"at":(\d+)\}$/.exec(localStorage.getItem(n))?.[1]) || 0;
    months.sort((a, b) => age(b) - age(a)).slice(MONTHS_KEPT).forEach((n) => localStorage.removeItem(n));
  } catch {
    // Storage is full or switched off. An old copy must not stay and look like the newest one.
    try { localStorage.removeItem(name); } catch { /* switched off */ }
  }
};

/** At logout, and when the storage is needed for something that is not sent yet. */
export const forgetSaved = () => {
  memory.clear();
  try { storedNames().forEach((name) => localStorage.removeItem(name)); } catch { /* switched off */ }
};
