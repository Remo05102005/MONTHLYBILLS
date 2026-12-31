import { bookPages } from './bookPages';

const day = (date, dayExpense) => ({ date, transactions: [{ id: date }], dayIncome: 0, dayExpense });
const december = new Date(2026, 11, 1);

test('a page for every day up to today, with the sum of the month so far', () => {
  const pages = bookPages([day('2026-12-05', 50), day('2026-12-02', 100)], december, new Date(2026, 11, 6, 23));
  expect(pages.map((page) => page.date.slice(8))).toEqual(['01', '02', '03', '04', '05', '06']);
  expect(pages.map((page) => page.spentSoFar)).toEqual([0, 100, 100, 100, 150, 150]);
  expect(pages[2].transactions).toEqual([]);
});

test('a past month is whole, and a record on a later day has its page', () => {
  expect(bookPages([], new Date(2026, 1, 1), new Date(2026, 11, 6))).toHaveLength(28);
  expect(bookPages([day('2026-12-20', 5)], december, new Date(2026, 11, 6))).toHaveLength(20);
  expect(bookPages([], new Date(2027, 0, 1), new Date(2026, 11, 6))).toHaveLength(1);
});
