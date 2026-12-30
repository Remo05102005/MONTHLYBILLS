import { budgetProgress, readPlan } from './monthPlan';

const today = new Date(2026, 1, 20, 12); // 20 Feb, a month of 28 days
const spend = (category, amount, more) => ({ id: `${category}${amount}`, type: 'expense', category, amount, date: today.toISOString(), ...more });

test('nothing or nonsense in the database gives an empty plan', () => {
  const empty = { total: 0, categories: {} };
  expect(readPlan(null)).toEqual(empty);
  expect(readPlan({ budgets: { total: 'x', categories: { Milk: -5, Unknown: 9 } }, bills: { a: null, b: 'x', c: { amount: 5 } } })).toEqual(empty);
});

test('income is not spending, and today counts as a day that is left', () => {
  const plan = readPlan({ budgets: { total: 1000, categories: { Milk: 100 } } });
  const { total, categories } = budgetProgress(plan, [spend('Milk', 90), spend('Eggs', '10'), spend('Salary', 5000, { type: 'income' })], today, today);
  expect(total).toMatchObject({ spent: 100, left: 900, daysLeft: 9, perDay: 100, state: 'fine' });
  expect(categories).toEqual([{ name: 'Milk', limit: 100, spent: 90, left: 10, percent: 90, state: 'close' }]);
  expect(budgetProgress(plan, [spend('Eggs', 1200)], today, today).total).toMatchObject({ left: -200, percent: 100, perDay: 0, state: 'over' });
  expect(budgetProgress(plan, [], new Date(2026, 0, 1), today).total.daysLeft).toBe(0);
});
