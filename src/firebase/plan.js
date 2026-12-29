import { push, ref, remove, runTransaction, set } from 'firebase/database';
import { realtimeDb } from './config';
import { getData } from './database';
import { getMonthYearPath } from '../utils/transactionPathUtils';
import { BILL_CATEGORY, billPaymentId, readPlan } from '../utils/monthPlan';

// users/{uid}/plan holds the monthly budget and the regular bills:
//   budgets/total              a number
//   budgets/categories/{name}  a number
//   bills/{id}                 { name, amount, dueDay }
// It lies beside the expenses. Expenses only gain a record when a bill is marked paid.

const planPath = (uid) => `users/${uid}/plan`;

export const getPlan = async (uid) => readPlan(await getData(planPath(uid)));

export const saveBudgets = (uid, { total, categories }) =>
  set(ref(realtimeDb, `${planPath(uid)}/budgets`), { total, categories });

export const saveBill = (uid, { id, name, amount, dueDay }) => {
  const key = id || push(ref(realtimeDb, `${planPath(uid)}/bills`)).key;
  return set(ref(realtimeDb, `${planPath(uid)}/bills/${key}`), { name, amount, dueDay });
};

/** Takes the bill off the list. The expenses that were added for it stay. */
export const removeBill = (uid, id) => remove(ref(realtimeDb, `${planPath(uid)}/bills/${id}`));

/**
 * Adds this month's expense for a bill. An expense that is already there is never written over, so two taps, or two
 * phones, still make one expense. Returns false when it was there already.
 */
export const payBill = async (uid, bill, amount, now = new Date()) => {
  const path = `users/${uid}/transactions/${getMonthYearPath(now)}/${billPaymentId(bill.id, now)}`;
  const { committed } = await runTransaction(ref(realtimeDb, path), (existing) => (existing ? undefined : {
    type: 'expense',
    category: BILL_CATEGORY,
    subCategory: bill.name,
    amount,
    date: now.toISOString(),
  }));
  return committed;
};
