import { sameRecord } from './sameRecord';

/**
 * The new list, with the old object for every record that did not change. Then only what changed is drawn again.
 * The old list itself, if nothing changed at all.
 */
export const keepSame = (before, now) => {
  const old = new Map(before.map((record) => [record.id, record]));
  const next = now.map((record) => (sameRecord(old.get(record.id), record) ? old.get(record.id) : record));
  return next.length === before.length && next.every((record, i) => record === before[i]) ? before : next;
};
