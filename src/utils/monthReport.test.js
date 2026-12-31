import { comparisonText, countText, diaryOf, diaryText, entriesPerDay, goneText, itemText, monthReport, rupees, lastMonths, averageText, keyFigures, largestExpenses, shortAmount, spentPerDay, totalsSoFar, usedText } from './monthReport';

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
  expect(report.biggest).toMatchObject({ name: 'Rent', change: 300 });
  expect(comparisonText(report)).toBe('₹280 more than by 10 November');
  expect(itemText(report.items[1], 'November')).toBe('22%, ₹50 less');
});

test('notes are the diary, and change nothing else in the report', () => {
  const note = (month, day, description) => spent(month, day, undefined, undefined, { id: description, type: 'note', description });
  const notes = [note(12, 9, 'late'), note(12, 2, 'gold'), note(12, 2, 'locker'), note(11, 5, 'before')];
  const today = new Date(2026, 11, 10);
  const { entries, ...without } = monthReport(transactions, december, today);
  const withNotes = monthReport([...transactions, ...notes], december, today);
  expect(withNotes).toMatchObject(without);
  expect(keyFigures(withNotes)).toEqual(keyFigures({ ...without, entries }));
  expect(largestExpenses(withNotes)).toEqual(largestExpenses({ entries }));
  const diary = diaryOf(withNotes);
  expect(diary.map((day) => [day.date.getDate(), day.entries.map((t) => t.id)])).toEqual([[2, ['gold', 'locker']], [9, ['late']]]);
  expect(diaryText(diary)).toBe('3 notes on 2 days');
  expect(countText(withNotes.entries)).toBe('4 transactions, 3 notes');
  // A month with notes only has nothing to compare with, and does not lower the average.
  expect(monthReport([...transactions.slice(0, 4), ...notes], december, today).change).toBeNull();
  expect(lastMonths(notes, december, 2).map((m) => m.recorded)).toEqual([false, false]);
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
  const months = lastMonths(transactions, new Date(2026, 11, 31));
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

test('the changes name what went up and down, largest first', () => {
  const { changes } = monthReport(transactions, december, new Date(2026, 11, 10));
  expect(changes).toEqual([
    { name: 'Rent', was: 0, is: 300, change: 300 }, { name: 'Milk', was: 150, is: 100, change: -50 },
    { name: 'Petrol', was: 0, is: 50, change: 50 }, { name: 'Fruits', was: 20, is: 0, change: -20 },
  ]);
  expect(monthReport(transactions, new Date(2026, 10, 1), new Date(2026, 11, 10)).changes).toEqual([]);
});

test('the totals by day end at today, and at the sum of the month', () => {
  const running = monthReport(transactions, december, new Date(2026, 11, 10));
  expect(totalsSoFar(running)).toEqual([0, 100, 400, 450, 450, 450, 450, 450, 450, 450]);
  expect(running.totalsBefore).toHaveLength(30);
  expect(running.totalsBefore[29]).toBe(1170);
  expect(running.spentBefore).toBe(1170);
  // An entry for a later day still counts.
  const ahead = totalsSoFar(monthReport([...transactions, spent(12, 20, 'Gift', 50)], december, new Date(2026, 11, 10)));
  expect([ahead.length, ahead[19]]).toEqual([20, 500]);
});

test('the key figures count only the days that have passed', () => {
  const report = monthReport(transactions, december, new Date(2026, 11, 10));
  expect(keyFigures(report).map((f) => [f.value, f.note])).toEqual([
    ['₹45', 'Over 10 days'], ['₹300', 'Thursday, 3 December'], ['Bills', '67% of all spending'], ['7', 'Of 10 days'],
  ]);
  expect(keyFigures(monthReport([earned(12, 5)], december))).toEqual([]);
  expect(largestExpenses(report, 2).map((t) => t.amount)).toEqual([300, 100]);
});

test('what was used of the earned money, and the average month', () => {
  expect(usedText({ earned: 1000, spent: 450, saved: 550 })).toBe('45% of the earned money is spent');
  expect(usedText({ earned: 1000, spent: 999, saved: 1 })).toBe('99% of the earned money is spent');
  expect(usedText({ earned: 100, spent: 150.5, saved: -50.5 })).toBe('Spent ₹50.50 more than earned');
  expect(usedText({ earned: 0, spent: 5, saved: -5 })).toBe('');
  expect(usedText({ earned: 5, spent: 0, saved: 5 })).toBe('');
  const months = lastMonths([...transactions, spent(10, 1, 'Milk', 30)], december, 6);
  expect(months.map((m) => [m.spent, m.earned])).toEqual([[0, 0], [0, 0], [0, 0], [30, 0], [1170, 900], [450, 1000]]);
  expect(averageText(months)).toBe('₹600 a month on average from October to November');
  expect(averageText(lastMonths(transactions, december))).toBe('');
  expect([950, 6540, 54320, 123456, -20].map(shortAmount)).toEqual(['950', '6.5k', '54k', '1.2L', '-20']);
});
