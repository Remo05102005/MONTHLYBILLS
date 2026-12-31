import { monthView, spentByCategory } from './monthView';

const at = (day, more) => ({ id: `t${day}`, type: 'expense', category: 'Food', amount: 100, date: new Date(2026, 11, day, 10).toISOString(), ...more });
const december = new Date(2026, 11, 15);
const view = (list, today = new Date(2026, 11, 10)) => monthView(list, december, today);

test('sums, days and running balance of a month', () => {
  const { entries, statistics, groups, chart } = view([
    at(5, { id: 'late', date: new Date(2026, 11, 5, 20).toISOString(), amount: 50 }),
    at(2, { id: 'pay', type: 'income', amount: 1000 }),
    at(5, { id: 'early' }),
  ]);
  expect(entries.map((t) => t.id)).toEqual(['late', 'pay', 'early']); // as they came
  expect(statistics).toEqual({
    income: 1000, expenses: 150, savings: 850, savingsRate: 85, avgDailyExpense: 15, maxDailyExpense: 150, activeDays: 1,
  });
  expect(groups.map((day) => [day.date, day.dayIncome, day.dayExpense])).toEqual([['2026-12-05', 0, 150], ['2026-12-02', 1000, 0]]);
  expect(groups[0].transactions.map((t) => [t.id, t.cumulativeSum])).toEqual([['early', 900], ['late', 850]]);
  expect(chart).toEqual([
    { date: '02', fullDate: '2026-12-02', expense: 0, income: 1000, transactions: 1 },
    { date: '05', fullDate: '2026-12-05', expense: 150, income: 0, transactions: 2 },
  ]);
});

test('first and last moment belong to the month, their neighbours do not', () => {
  const moment = (id, ...parts) => at(1, { id, date: new Date(...parts).toISOString() });
  const { entries } = view([
    moment('before', 2026, 10, 30, 23, 59, 59, 999),
    moment('first', 2026, 11, 1),
    moment('last', 2026, 11, 31, 23, 59, 59, 999),
    moment('after', 2027, 0, 1),
  ]);
  expect(entries.map((t) => t.id)).toEqual(['first', 'last']);
});

test('one broken record does not spoil the month', () => {
  const { entries, statistics } = view([at(3), at(4, { amount: undefined }), at(5, { amount: 'x' }), at(6, { amount: '25' }), at(7, { date: undefined }), at(8, { date: 'no date' })]);
  expect(entries).toHaveLength(4);
  expect(statistics.expenses).toBe(125);
});

test('a note is on its day, and in no sum, average or chart', () => {
  const list = [at(3), at(4, { type: 'income', amount: 500 })];
  const notes = [3, 6].map((day) => at(day, { id: `n${day}`, type: 'note', category: undefined, amount: undefined, description: 'Bought gold' }));
  const [without, withNotes] = [view(list), view([...list, ...notes])];
  expect(withNotes.statistics).toEqual(without.statistics);
  expect(withNotes.chart).toEqual(without.chart);
  expect(withNotes.groups.map((day) => day.transactions.map((t) => t.id))).toEqual([['n6'], ['t4'], ['t3', 'n3']]);
  expect(spentByCategory([...list, ...notes])).toEqual(spentByCategory(list));
});

test('an empty month, and one with expenses only', () => {
  expect(view([])).toEqual({
    entries: [], groups: [], chart: [], parts: [], spentPerDay: Array(31).fill(0),
    statistics: { income: 0, expenses: 0, savings: 0, savingsRate: 0, avgDailyExpense: 0, maxDailyExpense: 0, activeDays: 0 },
  });
  expect(view([at(1)]).statistics.savingsRate).toBe(-100);
});

test('what was spent on each day, and on what, largest first', () => {
  const { spentPerDay, parts } = view([at(2), at(2, { id: 'b', category: 'Milk', amount: 250 }), at(4, { type: 'income', amount: 900 }), at(5, { category: undefined, amount: 20 })]);
  expect(spentPerDay).toHaveLength(31);
  expect(spentPerDay.slice(0, 5)).toEqual([0, 350, 0, 0, 20]);
  expect(parts).toEqual([{ name: 'Milk', amount: 250 }, { name: 'Food', amount: 100 }, { name: 'Others', amount: 20 }]);
});

test('records stay as they are', () => {
  const list = Object.freeze([Object.freeze(at(3))]);
  expect(view(list).entries[0]).toBe(list[0]);
});

test('spent by category, largest first, without income', () => {
  expect(spentByCategory([at(1), at(2, { category: 'Bills', subCategory: 'Rent', amount: 900 }), at(3), at(4, { type: 'income' })]))
    .toEqual([['Bills - Rent', 900], ['Food', 200]]);
});
