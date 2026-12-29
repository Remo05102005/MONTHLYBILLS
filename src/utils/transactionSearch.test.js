import { searchTransactions, sortNewestFirst, toCsv } from './transactionSearch';

const list = [
  { id: '1', type: 'expense', category: 'Petrol', subCategory: 'Bike', amount: 500, description: 'Full tank', date: '2026-01-02T06:00:00.000Z' },
  { id: '2', type: 'expense', category: 'Milk', amount: 60, date: '2026-03-02T06:00:00.000Z' },
  { id: '3', type: 'expense', category: 'Others', amount: 5 },
];
const ids = (found) => found.map((t) => t.id);

test('every word has to match, in any field', () => {
  expect(ids(searchTransactions(list, ' TANK bike 500 '))).toEqual(['1']);
  expect(ids(searchTransactions(list, 'bike milk'))).toEqual([]);
  expect(ids(searchTransactions(list, '  '))).toEqual(['1', '2', '3']);
});

test('newest first, and a record without a date does not break the list', () => {
  expect(ids(sortNewestFirst(list))).toEqual(['2', '1', '3']);
});

test('the spreadsheet keeps commas and quotes, and does not run notes as formulas', () => {
  const csv = toCsv([{ ...list[0], description: 'a, "b"' }, { ...list[2], description: '=1+1' }]).split('\r\n');
  expect(csv[0]).toBe('Date,Time,Type,Category,Subcategory,Amount,Note');
  expect(csv[1]).toMatch(/^2026-01-02,\d\d:\d\d,Expense,Petrol,Bike,500,"a, ""b"""$/);
  expect(csv[2]).toBe(",,Expense,Others,,5,'=1+1");
});
