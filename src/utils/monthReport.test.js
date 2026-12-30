import { comparisonText, entriesPerDay, goneText, itemText, monthReport, rupees, spentPerDay, spentPerMonth } from './monthReport';

const december = new Date(2026, 11, 1);
const spent = (month, day, category, amount, more) => ({ id: `${month}-${day}-${category}`, type: 'expense', category, amount, date: new Date(2026, month - 1, day, 12).toISOString(), ...more });
const earned = (month, amount) => spent(month, 1, 'Salary', amount, { type: 'income' });

const transactions = [
  earned(12, 1000), spent(12, 2, 'Milk', 100), spent(12, 3, 'Bills', 300, { subCategory: 'Rent' }), spent(12, 4, 'Petrol', '50'),
  earned(11, 900), spent(11, 2, 'Milk', 150), spent(11, 3, 'Fruits', 20), spent(11, 28, 'Milk', 1000),
];

test('a running month is compared with the same days of the month before', () => {
  const report = monthReport(transactions, december, new Date(2026, 11, 10));
  expect(report).toMatchObject({ spent: 450, earned: 1000, saved: 550, running: true, change: 280 });
  expect(report.items.map((i) => [i.name, i.amount, i.change, i.isNew])).toEqual([['Bills', 300, 300, true], ['Milk', 100, -50, false], ['Petrol', 50, 50, true]]);
  expect(report.gone).toEqual([{ name: 'Fruits', amount: 20 }]);
  expect(report.biggest).toEqual({ name: 'Rent', change: 300 });
  expect(comparisonText(report)).toBe('₹280 more than by 10 November');
  expect(itemText(report.items[1], 'November')).toBe('22%, ₹50 less');
});

test('a finished month is compared with the whole month before', () => {
  for (const today of [new Date(2026, 11, 31, 8), new Date(2027, 2, 5)]) {
    const report = monthReport(transactions, december, today);
    expect(report).toMatchObject({ running: false, change: -720, biggest: { name: 'Milk', change: -1050 } });
    expect(comparisonText(report)).toBe('₹720 less than in November');
  }
});

test('says so when there is nothing to compare with', () => {
  const report = monthReport(transactions, new Date(2026, 10, 1), new Date(2026, 11, 10));
  expect(report).toMatchObject({ spent: 1170, change: null, biggest: undefined, gone: [] });
  expect(comparisonText(report)).toBe('Nothing in October to compare with');
});

test('odd records do not break the sums, and what is not income counts as spent, as on Home', () => {
  const odd = [spent(12, 5, 'Eggs', 'abc'), spent(12, 5, undefined, 70, { type: undefined }), { type: 'expense', amount: 5, date: 'x' }, { type: 'expense', amount: 5 }];
  const report = monthReport([...transactions, ...odd], december, new Date(2027, 2, 5));
  expect(report.spent).toBe(520);
  expect(report.items.find((i) => i.name === 'Others').amount).toBe(70);
});

test('days and months add up to the same total', () => {
  const report = monthReport(transactions, december, new Date(2027, 2, 5));
  expect(spentPerDay(report).reduce((a, b) => a + b)).toBe(450);
  expect(spentPerDay(report)[2]).toBe(300);
  const months = spentPerMonth(transactions, new Date(2026, 11, 31));
  expect(months).toHaveLength(12);
  expect(months.slice(-2).map((m) => m.spent)).toEqual([1170, 450]);
});

test('subcategories stand under their category, and add up to it', () => {
  const report = monthReport([
    spent(12, 1, 'Bills', 300, { subCategory: 'Rent' }), spent(12, 2, 'Bills', 20, { subCategory: 'rent ' }), spent(12, 3, 'Bills', 5, { subCategory: 'Rent' }),
    spent(12, 4, 'Bills', 50), spent(12, 5, 'Bills', 0, { subCategory: 'Gas' }), spent(12, 6, 'Milk', 30), spent(12, 7, 'Eggs', 0),
    spent(11, 1, 'Bills', 325, { subCategory: 'RENT' }), spent(11, 1, 'Bills', 90, { subCategory: 'Gas' }),
  ], december, new Date(2027, 2, 5));
  expect(report.items.map(({ name, amount, parts }) => [name, amount, parts])).toEqual([
    ['Bills', 375, [{ name: 'Rent', amount: 325 }, { name: 'No subcategory', amount: 50 }]],
    ['Milk', 30, []],
  ]);
  expect(report.items.reduce((total, item) => total + item.amount, 0)).toBe(report.spent);
  // Spelled differently, but the same rent.
  expect(goneText(report)).toBe('Not this month: Gas (₹90 in November)');
});

test('amounts are exact, so that they add up as on Home', () => {
  expect([0, 1234567, 33.5, 0.1 + 0.2, -40, 'x'].map(rupees)).toEqual(['₹0', '₹12,34,567', '₹33.50', '₹0.30', '-₹40', '₹0']);
});

test('the entries of a day stand together with what was spent', () => {
  const days = entriesPerDay(monthReport([spent(12, 9, 'Milk', 10), earned(12, 500), spent(12, 1, 'Eggs', 5), spent(12, 9, 'Fruits', 7)], december));
  expect(days.map((d) => [d.date.getDate(), d.spent, d.entries.length])).toEqual([[1, 5, 2], [9, 17, 2]]);
});
