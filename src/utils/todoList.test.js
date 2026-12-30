import { dueOf, dueText, quickDates, splitTodos, toInput } from './todoList';

const todos = [
  { id: 'plain-old', title: 'Rice', category: 'shopping', createdAt: '2026-01-01' },
  { id: 'later', title: 'Bank', dueDate: '2026-02-05T10:00:00.000Z' },
  { id: 'plain-new', title: 'Dal', description: 'from the RICE shop', createdAt: '2026-01-02' },
  { id: 'soon', title: 'Bill', dueDate: '2026-02-01T10:00:00.000Z' },
  { id: 'bare' },
  { id: 'bad-date', title: 'Odd', dueDate: 'soon', createdAt: '2026-01-03' },
  { id: 'done-1', title: 'A', completed: true, updatedAt: '2026-01-01' },
  { id: 'done-2', title: 'B', completed: true, updatedAt: '2026-01-05' },
];
const ids = (list) => list.map((t) => t.id);

test('every task is in exactly one list, in a useful order', () => {
  const { open, done } = splitTodos(todos);
  expect(ids(open)).toEqual(['soon', 'later', 'bad-date', 'plain-new', 'plain-old', 'bare']);
  expect(ids(done)).toEqual(['done-2', 'done-1']);
});

test('search looks at title and notes, category at its own field', () => {
  expect(ids(splitTodos(todos, { search: ' rice ' }).open)).toEqual(['plain-new', 'plain-old']);
  expect(ids(splitTodos(todos, { category: 'shopping' }).open)).toEqual(['plain-old']);
});

test('deadlines', () => {
  const now = new Date(2026, 0, 10, 20, 0);
  expect(dueOf({ dueDate: 'soon' })).toBe(null);
  expect(dueText(new Date(2026, 0, 10, 9, 30), now)).toBe('Today, 9:30 AM');
  expect(dueText(new Date(2026, 0, 11, 9), now)).toBe('Tomorrow, 9:00 AM');
  expect(dueText(new Date(2025, 0, 11, 9), now)).toBe('11 Jan 2025, 9:00 AM');
  expect(quickDates(now).every((q) => q.date > now)).toBe(true);
  expect(new Date(toInput(new Date(2026, 0, 10, 9, 30)))).toEqual(new Date(2026, 0, 10, 9, 30));
});
