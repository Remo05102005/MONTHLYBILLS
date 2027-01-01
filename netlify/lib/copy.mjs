// What the backup knows about an account's data. Only calculations: no database and no storage.
// Paths are below the account, such as "todos/-Oa1" or "transactions/12_2026/-Oa2".

// The lists whose records are never just deleted: the app moves them to `trash` (src/firebase/trash.js).
const KEPT = ['transactions', 'notes', 'todos', 'weights', 'measurements'];
// How deep the single records lie. Anything not named here is one value, such as the name of the person.
const DEPTH = { transactions: 2, customSubcategories: 2, notes: 1, todos: 1, weights: 1, measurements: 1, daily: 1, settings: 1, sessions: 1, trash: 1, widgetTokens: 1 };
const MANY = 5;

const isObject = (value) => !!value && typeof value === 'object';
const has = (object, key) => isObject(object) && Object.prototype.hasOwnProperty.call(object, key);

/** No empty or strange parts: a path is put into an address and into an object. */
export const isPath = (path) => typeof path === 'string' && path.length < 500
  && path.split('/').every((part) => part && !/[.#$[\]\p{Cc}]/u.test(part) && !['__proto__', 'constructor', 'prototype'].includes(part));

export const valueAt = (data, path) => path.split('/').reduce((value, part) => (has(value, part) ? value[part] : null), data) ?? null;

/** Changes `data`. null deletes, and so does not leave an empty list behind, as in the database. */
export const putAt = (data, path, value) => {
  const parts = path.split('/');
  const last = parts.pop();
  const trail = [data];
  for (const part of parts) {
    const here = trail.at(-1);
    if (!has(here, part) || !isObject(here[part])) {
      if (value === null) return;
      here[part] = {};
    }
    trail.push(here[part]);
  }
  if (value !== null) { trail.at(-1)[last] = value; return; }
  delete trail.at(-1)[last];
  for (let i = parts.length; i > 0 && !Object.keys(trail[i]).length; i -= 1) delete trail[i - 1][parts[i - 1]];
};

/** Every record: [path, value] */
const records = (data, names = Object.keys(data || {})) => names.flatMap((name) => {
  let found = has(data, name) ? [[name, data[name]]] : [];
  for (let i = 0; i < (DEPTH[name] || 0); i += 1) {
    found = found.flatMap(([path, value]) => (isObject(value) ? Object.entries(value).map(([key, its]) => [`${path}/${key}`, its]) : []));
  }
  return found;
});

const idOf = (path) => path.split('/').pop();
const listOf = (path) => path.slice(0, path.lastIndexOf('/'));

export const countRecords = (data) => records(data, KEPT).length;

/** Tells whether a record that `data` does not have at its old place was deleted or moved by the app itself. */
const explains = (data) => {
  const places = {};
  records(data, ['transactions']).forEach(([path]) => { (places[idOf(path)] ||= []).push(path); });
  return (path) => valueAt(data, `trash/${idOf(path)}`) !== null
    || (path.startsWith('transactions/') && (places[idOf(path)] || []).some((place) => place !== path));
};

/** The records of `copy` that are gone from `main` without a trace of a delete. */
export const lostFrom = (copy, main) => {
  const isExplained = explains(main);
  return records(copy, KEPT).map(([path]) => path).filter((path) => valueAt(main, path) === null && !isExplained(path));
};

/** So much is gone that the copy must not follow: everything, a whole list, or a tenth of all. */
export const isDamaged = (copy, main) => {
  const lost = lostFrom(copy, main);
  if (!lost.length) return false;
  if (!isObject(main)) return true;
  if (lost.length < MANY) return false;
  if (lost.length * 10 >= countRecords(copy)) return true;
  const perList = {};
  lost.forEach((path) => { perList[listOf(path)] = (perList[listOf(path)] || 0) + 1; });
  return Object.entries(perList).some(([list, count]) => count >= MANY && valueAt(main, list) === null);
};

/** From the names alone: a list of the copy that the main database does not have at all needs a closer look. */
export const missesList = (copy, names, months) => {
  const isExplained = explains(copy); // the copy learns of a delete together with the trash
  return records(copy, KEPT).some(([path]) => {
    const [name, month] = path.split('/');
    return (!has(names, name) || (name === 'transactions' && !has(months, month))) && !isExplained(path);
  });
};

/** What the main database needs to have everything again: { path: value }. Nothing that it has is changed. */
export const missingIn = (main, copy) => {
  const isExplained = explains(main);
  return Object.fromEntries(records(copy).filter(([path, value]) => {
    if (!isPath(path) || valueAt(main, path) !== null) return false;
    const [name] = path.split('/');
    if (KEPT.includes(name)) return !isExplained(path);
    // Put back from the trash meanwhile
    if (name === 'trash') return !(value?.from && isPath(value.from) && valueAt(main, value.from) !== null);
    return true;
  }));
};

/** The changed records as the main database has them now. A record that vanished without the trash stays in the copy. */
export const follow = (copy, values) => {
  const list = Object.entries(values);
  list.filter(([, value]) => value !== null).forEach(([path, value]) => putAt(copy, path, value));
  const isExplained = explains(copy);
  list.filter(([, value]) => value === null).forEach(([path]) => {
    if (!KEPT.includes(path.split('/')[0]) || isExplained(path)) putAt(copy, path, null);
  });
  return copy;
};

const timeOf = (mark) => String(mark).split('-').map(Number);
export const byMark = (a, b) => {
  const [time, count] = timeOf(a.mark);
  const [otherTime, otherCount] = timeOf(b.mark);
  return time - otherTime || (count || 0) - (otherCount || 0);
};

/** The changes that phones made while the main database was away, put into the copy in the order of their time. */
export const withChanges = (copy, lists) => {
  lists.flatMap((list) => Object.entries(list).map(([path, change]) => ({ path, ...change }))).sort(byMark)
    .forEach(({ path, to, also }) => Object.entries({ [path]: to, ...also }).forEach(([place, value]) => putAt(copy, place, value ?? null)));
  return copy;
};
