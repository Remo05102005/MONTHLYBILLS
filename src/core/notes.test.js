import { findNotes, noteDay, noteList, noteParts } from './notes';

test('the note changed last comes first, and a broken record is left out', () => {
  const list = noteList({ a: { text: 'old', updatedAt: '2026-01-01' }, b: { text: 'new', updatedAt: '2026-02-01' }, c: { updatedAt: '2026-03-01' }, d: null });
  expect(list.map((note) => note.id)).toEqual(['b', 'a']);
  expect(noteList(null)).toEqual([]);
});

test('a search finds all its words in any order', () => {
  const notes = [{ text: 'Locker 12\nState Bank' }, { text: 'Bank holiday' }];
  expect(findNotes(notes, ' bank LOCKER ')).toEqual([notes[0]]);
  expect(findNotes(notes, '')).toEqual(notes);
});

test('the first line is the title', () => {
  expect(noteParts('\nLocker\n\n12\n34 ')).toEqual({ title: 'Locker', rest: '12\n34' });
  expect(noteParts('One line')).toEqual({ title: 'One line', rest: '' });
});

test('the day is short, and an unreadable one stays empty', () => {
  const now = new Date(2027, 0, 1, 12);
  expect(noteDay({ updatedAt: new Date(2027, 0, 1, 9, 5).toISOString() }, now)).toBe('Today, 9:05 am');
  expect(noteDay({ updatedAt: new Date(2026, 11, 31).toISOString() }, now)).toBe('31 Dec 2026');
  expect(noteDay({}, now)).toBe('');
});
