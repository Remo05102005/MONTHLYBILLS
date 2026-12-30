import { endOfMonth, isSameMonth } from 'date-fns';
import { expenseCategories } from '../constants/categories';

// The sums behind the budget. Plain functions: nothing here reads or writes the database.

const positive = (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0);

export const rupees = (amount) => `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;

/** What is in the database, made safe to use: missing or odd values are left out. */
export const readPlan = (raw) => {
  const budgets = raw?.budgets || {};
  const categories = {};
  Object.keys(expenseCategories).forEach((name) => {
    const limit = positive(budgets.categories?.[name]);
    if (limit) categories[name] = limit;
  });
  return { total: positive(budgets.total), categories };
};

export const hasBudget = (plan) => plan.total > 0 || Object.keys(plan.categories).length > 0;

const compare = (limit, spent) => ({
  limit,
  spent,
  left: limit - spent,
  percent: Math.min(100, (spent / limit) * 100),
  state: spent > limit ? 'over' : spent >= limit * 0.8 ? 'close' : 'fine',
});

/** Spending against each limit, for the expenses of one month. */
export const budgetProgress = (plan, transactions, month, today = new Date()) => {
  const spentBy = {};
  let spent = 0;
  transactions.forEach((t) => {
    if (t.type === 'income') return;
    const amount = Number(t.amount) || 0;
    spent += amount;
    spentBy[t.category] = (spentBy[t.category] || 0) + amount;
  });
  // Counting today, so that the last day of the month still has one.
  const daysLeft = isSameMonth(month, today) ? endOfMonth(today).getDate() - today.getDate() + 1 : 0;
  const total = plan.total ? compare(plan.total, spent) : null;
  return {
    total: total && { ...total, daysLeft, perDay: daysLeft && total.left > 0 ? total.left / daysLeft : 0 },
    categories: Object.entries(plan.categories).map(([name, limit]) => ({ name, ...compare(limit, spentBy[name] || 0) })),
  };
};

export const perDay = ({ perDay: amount, daysLeft }) =>
  `about ₹${Math.floor(amount).toLocaleString('en-IN')} a day for ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`;
