import { format } from 'date-fns';
import { computeJourney, isWeight, readWeights } from './weightAnalytics';

test('records that cannot be read are left out instead of crashing the page', () => {
  const list = readWeights({
    a: { date: '2026-01-02', weight: 80 },
    b: { date: 'nonsense', weight: 79, createdAt: '2026-01-05T06:00:00.000Z' },
    c: { date: 'nonsense', weight: 79 },
    d: { date: '2026-01-03' },
    e: { date: '2026-01-04', weight: '78.5' },
    f: null,
  });
  expect(list.map((w) => [w.id, w.weight])).toEqual([['b', 79], ['e', 78.5], ['a', 80]]);
  expect(readWeights(null)).toEqual([]);
});

test('of two weights on one day, the later one is the current weight', () => {
  const list = readWeights({
    a: { date: '2026-01-02', weight: 80, createdAt: '2026-01-02T02:00:00.000Z' },
    b: { date: '2026-01-02', weight: 79, createdAt: '2026-01-02T12:00:00.000Z' },
  });
  expect(list[0].weight).toBe(79);
  expect(computeJourney(list).current).toBe(79);
  expect(format(list[0].date, 'yyyy-MM-dd')).toBe('2026-01-02');
});

test('a missed decimal point is caught', () => {
  expect([70.5, '70.5', 705, 7, '', 'abc'].map(isWeight)).toEqual([true, true, false, false, false, false]);
});
