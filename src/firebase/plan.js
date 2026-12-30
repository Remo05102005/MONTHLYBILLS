import { ref, set } from 'firebase/database';
import { realtimeDb } from './config';
import { getData } from './database';
import { readPlan } from '../utils/monthPlan';

// users/{uid}/plan holds the monthly budget:
//   budgets/total              a number
//   budgets/categories/{name}  a number
// Some accounts also have plan/bills, from a feature that was removed. It is left alone, so never write plan as a whole.

const planPath = (uid) => `users/${uid}/plan`;

export const getPlan = async (uid) => readPlan(await getData(planPath(uid)));

export const saveBudgets = (uid, { total, categories }) =>
  set(ref(realtimeDb, `${planPath(uid)}/budgets`), { total, categories });
