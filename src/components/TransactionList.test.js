import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import TransactionList, { searchDays } from './TransactionList';

global.IS_REACT_ACT_ENVIRONMENT = true;

const txn = (id, more) => ({ id, type: 'expense', category: 'Food', amount: 100, cumulativeSum: -100, date: '2026-12-05T10:00:00.000Z', ...more });
const days = [
  { date: '2026-12-05', dayIncome: 0, dayExpense: 1500, transactions: [txn('a', { description: 'Milk' }), txn('b', { amount: 1400, subCategory: 'Lunch' })] },
  { date: '2026-12-04', dayIncome: 9000, dayExpense: 0, transactions: [txn('c', { type: 'income', category: 'Salary', amount: 9000 })] },
];

test('search finds notes, categories and subcategories, and keeps the running balance', () => {
  expect(searchDays(days, '  ')).toBe(days);
  expect(searchDays(days, 'MILK').map((d) => d.transactions.map((t) => t.id))).toEqual([['a']]);
  expect(searchDays(days, 'lunch')[0].transactions[0].cumulativeSum).toBe(-100);
  expect(searchDays(days, 'salary')[0]).toBe(days[1]); // the same object, so it is not drawn again
  expect(searchDays(days, 'zzz')).toEqual([]);
  expect(searchDays([{ ...days[0], transactions: [txn('n', { description: 42, category: undefined })] }], '42')).toHaveLength(1);
});

describe.each([['phone', true], ['computer', false]])('on a %s', (name, isMobile) => {
  let box;
  let root;
  const calls = [];
  const on = (kind) => (value) => calls.push([kind, value.id || value.date]);
  const handlers = { onDay: on('day'), onOpen: on('open'), onEdit: on('edit'), onDelete: on('delete') };
  const show = (props) => act(() => root.render(<TransactionList days={days} loading={false} isMobile={isMobile} {...handlers} {...props} />));

  beforeEach(() => {
    calls.length = 0;
    box = document.createElement('div');
    document.body.appendChild(box);
    root = createRoot(box);
  });
  afterEach(() => { act(() => root.unmount()); box.remove(); });

  test('shows every expense, and the buttons act on the right one', () => {
    show();
    expect(box.textContent).toContain('05 Dec 2026');
    expect(box.textContent).toContain('Food - Lunch');
    expect(box.textContent).toContain('₹1,400');
    act(() => { box.querySelectorAll('button.edit')[1].click(); });
    act(() => { box.querySelectorAll('button.delete')[2].click(); });
    // Edit and delete do not open the details as well
    expect(calls).toEqual([['edit', 'b'], ['delete', 'c']]);
    if (isMobile) {
      act(() => { box.querySelectorAll('.row')[0].click(); });
      act(() => { box.querySelectorAll('.dayHead')[1].click(); });
      expect(calls.slice(2)).toEqual([['open', 'a'], ['day', '2026-12-04']]);
    }
  });

  test('an empty month', () => {
    show({ days: [] });
    if (isMobile) expect(box.textContent).toContain('No transactions found');
    show({ days: [], loading: true });
    expect(box.textContent).not.toContain('No transactions found');
  });
});
