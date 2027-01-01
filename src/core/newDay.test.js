import { afterNewDay } from './newDay';

const seen = new Date(2026, 11, 31, 22);
const now = new Date(2027, 0, 1, 9);

test('nothing moves on the same day', () => expect(afterNewDay({ seen, now: new Date(2026, 11, 31, 23), month: seen, bookDay: 31 })).toBeNull());
test('the month of today moves on', () => expect(afterNewDay({ seen, now, month: seen, bookDay: 31 })).toEqual({ month: now, bookDay: 1 }));
test('another month that is shown stays', () => {
  const month = new Date(2026, 9, 1);
  expect(afterNewDay({ seen, now, month, bookDay: 5 })).toEqual({ month, bookDay: 5 });
});
test('in the same month, only the page of today moves on', () => {
  const next = new Date(2027, 0, 2, 9);
  expect(afterNewDay({ seen: now, now: next, month: now, bookDay: 1 })).toEqual({ month: next, bookDay: 2 });
  expect(afterNewDay({ seen: new Date(2027, 0, 9), now: new Date(2027, 0, 10), month: now, bookDay: 5 }).bookDay).toBe(5);
});
