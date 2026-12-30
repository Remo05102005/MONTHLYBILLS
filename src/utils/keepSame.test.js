import { keepSame } from './keepSame';

const a = { id: 'a', amount: 1, date: 'x' };
const b = { id: 'b', amount: 2, date: 'y' };

test('what did not change stays the same object, also when the database names its fields in another order', () => {
  const list = [a, b];
  expect(keepSame(list, [{ date: 'x', amount: 1, id: 'a' }, { ...b }])).toBe(list);
  const next = keepSame(list, [{ ...a }, { ...b, amount: 3 }, { id: 'c' }]);
  expect(next).toEqual([a, { ...b, amount: 3 }, { id: 'c' }]);
  expect(next[0]).toBe(a);
});

test('a record that is gone, and another order, make a new list', () => {
  expect(keepSame([a, b], [{ ...b }])).toEqual([b]);
  expect(keepSame([a, b], [{ ...b }, { ...a }])).toEqual([b, a]);
  expect(keepSame([a], [])).toEqual([]);
});
