import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { configureStore } from '@reduxjs/toolkit';

// A small stand-in for Firebase: every read waits until the test answers it.
const mockAuth = { currentUser: null };
const mockReads = [];
const mockUpdates = [];
jest.mock('../firebase/config', () => ({ auth: mockAuth }));
jest.mock('firebase/database', () => ({
  getDatabase: () => ({}),
  ref: (db, path) => path,
  get: (path) => new Promise((resolve, reject) => {
    mockReads.push({ path, answer: (value) => resolve({ exists: () => value !== null, val: () => value }), fail: () => reject(new Error('offline')) });
  }),
  update: async (path, changes) => { mockUpdates.push([path, changes]); },
  set: async () => {},
  remove: async () => {},
}));

const { default: reducer, fetchTransactionsByMonth, refreshTransactionsByMonth, updateTransactionAsync, deleteTransactionAsync, resetTransactions, showLastSeenMonth } = require('./transactionSlice');
const useOnReturn = require('../hooks/useOnReturn').default;
const { forgetSaved, remember } = require('../firebase/savedCopy');

const TOKEN = 'ab'.repeat(20);
const DEC = { startDate: new Date(2026, 11, 1), endDate: new Date(2026, 11, 31) };
const JAN = { startDate: new Date(2027, 0, 1), endDate: new Date(2027, 0, 31) };
const milk = { type: 'expense', category: 'Milk', amount: 45, description: 'two', date: '2026-12-10T06:00:00.000Z' };
const eggs = { type: 'expense', category: 'Eggs', amount: 60, date: '2026-12-11T06:00:00.000Z', widgetToken: TOKEN };
const settle = () => new Promise((r) => setTimeout(r, 5));
let store;
const ids = () => store.getState().transactions.transactions.map((t) => t.id);
const loadDecember = async (records) => {
  store.dispatch(fetchTransactionsByMonth(DEC));
  mockReads.pop().answer(records);
  await settle();
};

beforeEach(() => {
  mockAuth.currentUser = { uid: 'u1' };
  forgetSaved();
  mockReads.length = 0;
  mockUpdates.length = 0;
  store = configureStore({ reducer: { transactions: reducer } });
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

test('a refresh adds the widget expense once and shows no loading', async () => {
  await loadDecember({ a: milk });
  store.dispatch(refreshTransactionsByMonth(DEC));
  store.dispatch(refreshTransactionsByMonth(DEC)); // returning fires more than one event
  expect(mockReads.map((r) => r.path)).toEqual(['users/u1/transactions/12_2026']);
  expect(store.getState().transactions.loading).toBe(false);
  mockReads.pop().answer({ a: milk, w1767000000000123456: eggs });
  await settle();
  expect(ids()).toEqual(['a', 'w1767000000000123456']);
});

test('a refresh that finds nothing new changes nothing, and one that fails neither', async () => {
  await loadDecember({ a: milk });
  const before = store.getState();
  store.dispatch(refreshTransactionsByMonth(DEC));
  mockReads.pop().answer({ a: milk });
  await settle();
  store.dispatch(refreshTransactionsByMonth(DEC));
  mockReads.pop().fail();
  await settle();
  expect(store.getState()).toBe(before);
});

test('a refresh gives way to a month opened meanwhile', async () => {
  await loadDecember({ a: milk });
  store.dispatch(refreshTransactionsByMonth(DEC));
  store.dispatch(fetchTransactionsByMonth(JAN));
  const [december, january] = mockReads;
  january.answer({ j: { ...milk, date: '2027-01-02T06:00:00.000Z' } });
  await settle();
  december.answer({ a: milk, b: eggs });
  await settle();
  expect(ids()).toEqual(['j']);
});

test('a refresh does not take the place of a load that is still open', async () => {
  store.dispatch(fetchTransactionsByMonth(DEC));
  store.dispatch(refreshTransactionsByMonth(DEC));
  expect(mockReads).toHaveLength(1);
  mockReads[0].answer({ a: milk });
  await settle();
  expect(ids()).toEqual(['a']);
});

test('a refresh asked before a delete does not bring the expense back', async () => {
  await loadDecember({ a: milk, b: eggs });
  store.dispatch(refreshTransactionsByMonth(DEC));
  await store.dispatch(deleteTransactionAsync({ id: 'b', monthYearPath: '12_2026' }));
  mockReads.pop().answer({ a: milk, b: eggs });
  await settle();
  expect(ids()).toEqual(['a']);
});

test('a reply that comes after logging out is dropped', async () => {
  store.dispatch(fetchTransactionsByMonth(DEC));
  mockAuth.currentUser = null;
  store.dispatch(resetTransactions());
  mockReads.pop().answer({ a: milk });
  await settle();
  expect(ids()).toEqual([]);
});

test('editing a widget expense drops its key, and moving it to another month is one step', async () => {
  const id = 'w1767000000000123456';
  await loadDecember({ [id]: { ...eggs, description: 'brown' } });
  const edited = { id, type: 'expense', category: 'Eggs', amount: 70, description: undefined, date: '2027-01-15T06:00:00.000Z' };
  await store.dispatch(updateTransactionAsync({ id, transaction: edited, previousMonthYearPath: '12_2026' }));
  const { description, ...saved } = edited;
  expect(mockUpdates).toEqual([['users/u1', { [`transactions/01_2027/${id}`]: saved, [`transactions/12_2026/${id}`]: null }]]);
  expect(ids()).toEqual([]); // it belongs to January now
});

test('an edit shows before the database has answered, and the other records stay the same objects', async () => {
  await loadDecember({ a: milk, b: eggs });
  const [first] = store.getState().transactions.transactions;
  const onKept = jest.fn(() => {
    const [same, edited] = store.getState().transactions.transactions;
    expect(same).toBe(first);
    expect(edited).toEqual({ ...milk, amount: 70, id: 'b' });
  });
  await store.dispatch(updateTransactionAsync({ id: 'b', transaction: { ...milk, amount: 70, id: 'b' }, previousMonthYearPath: '12_2026', onKept }));
  expect(onKept).toHaveBeenCalledTimes(1);
});

test('returning to the tab calls back once, and not again and again', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  const back = jest.fn();
  const Page = () => { useOnReturn(back); return null; };
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Page />));
  const comeBack = () => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); };
  comeBack();
  jest.advanceTimersByTime(200);
  expect(back).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 10; i += 1) { comeBack(); jest.advanceTimersByTime(200); }
  expect(back).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(3000);
  expect(back).toHaveBeenCalledTimes(2);
  comeBack();
  await act(async () => root.unmount());
  jest.advanceTimersByTime(5000);
  expect(back).toHaveBeenCalledTimes(2);
  jest.useRealTimers();
});

describe('the start with what this phone saw last', () => {
  const { getMonthYearPath } = require('../utils/transactionPathUtils');
  const month = getMonthYearPath(new Date());
  const list = `transactions/${month}`;
  const state = () => store.getState().transactions;
  const thisMonth = { startDate: new Date(), endDate: new Date() };

  test('shows this month before any question to the database, and only to its own account', () => {
    remember('u1', list, { a: milk });
    store.dispatch(showLastSeenMonth('u2'));
    expect(state()).toMatchObject({ transactions: [], month: null });
    store.dispatch(showLastSeenMonth('u1'));
    expect(state()).toMatchObject({ transactions: [{ ...milk, id: 'a' }], month });
    expect(mockReads).toHaveLength(0);
  });

  test('is replaced by the answer, and nothing is drawn again when the answer is the same', async () => {
    remember('u1', list, { a: milk });
    store.dispatch(showLastSeenMonth('u1'));
    const before = state().transactions;
    store.dispatch(fetchTransactionsByMonth(thisMonth));
    mockReads.pop().answer({ a: milk });
    await settle();
    expect(state().transactions).toBe(before);
    store.dispatch(fetchTransactionsByMonth(thisMonth));
    mockReads.pop().answer({ b: eggs });
    await settle();
    expect(ids()).toEqual(['b']);
  });

  test.each(['{"value":', '7', '"text"', '{"value":"text"}', '{"value":{"a":null}}'])('does not break on the broken copy %s', async (text) => {
    localStorage.setItem(`savedCopy:u1:${list}`, text);
    store.dispatch(showLastSeenMonth('u1'));
    store.dispatch(fetchTransactionsByMonth(thisMonth));
    mockReads.pop().answer({ a: milk });
    await settle();
    expect(ids()).toEqual(['a']);
  });
});

test('a month counts as known only when it was loaded, also when both months are empty', async () => {
  const month = () => store.getState().transactions.month;
  await loadDecember(null);
  expect(month()).toBe('12_2026');
  store.dispatch(fetchTransactionsByMonth(JAN));
  expect(month()).toBe('12_2026');
  mockReads.pop().fail();
  await settle();
  expect(month()).toBe('12_2026');
  store.dispatch(refreshTransactionsByMonth(JAN)); // coming back to the app tries once more
  mockReads.pop().answer(null);
  await settle();
  expect(month()).toBe('01_2027');
  store.dispatch(resetTransactions());
  expect(month()).toBeNull();
});
