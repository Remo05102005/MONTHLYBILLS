import { differenceInCalendarDays, endOfMonth, format, isSameMonth, isValid, startOfDay } from 'date-fns';
import { expenseCategories } from '../constants/categories';

// The sums behind "Budget & bills". Plain functions: nothing here reads or writes the database.

/** The category that a regular bill is saved under. Its name becomes the subcategory. */
export const BILL_CATEGORY = 'Bills';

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
  const bills = Object.entries(raw?.bills || {})
    .filter(([, bill]) => bill && typeof bill.name === 'string' && bill.name.trim())
    .map(([id, bill]) => ({
      id,
      name: bill.name.trim(),
      amount: positive(bill.amount),
      dueDay: Math.min(31, Math.max(1, Math.round(Number(bill.dueDay)) || 1)),
    }))
    .sort((a, b) => a.dueDay - b.dueDay || a.name.localeCompare(b.name));
  return { total: positive(budgets.total), categories, bills };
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

/** One fixed id per bill and month, so that a bill cannot be added twice. */
export const billPaymentId = (billId, month) => `bill_${billId}_${format(month, 'MM_yyyy')}`;

const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

/**
 * The bills of one month. A bill counts as paid when it was marked paid here, and also when an expense with its
 * name is there already, for example from the add form or the phone widget.
 */
export const billsOfMonth = (plan, transactions, month, today = new Date()) =>
  plan.bills.map((bill) => {
    const payment = transactions.find((t) => t.id === billPaymentId(bill.id, month))
      || transactions.find((t) => t.type !== 'income' && t.category === BILL_CATEGORY && sameName(t.subCategory, bill.name));
    const due = new Date(month.getFullYear(), month.getMonth(), Math.min(bill.dueDay, endOfMonth(month).getDate()));
    const paidOn = payment && new Date(payment.date);
    return {
      ...bill,
      due,
      paid: !!payment,
      paidAmount: payment ? Number(payment.amount) || 0 : 0,
      paidOn: paidOn && isValid(paidOn) ? paidOn : null,
      late: !payment && due < startOfDay(today),
    };
  });

const SOON = 3; // days ahead that a bill is worth a reminder

const daysUntil = (bill, today) => differenceInCalendarDays(bill.due, today);

/** "was due 5 Dec", "due today", "due in 2 days" or, further away, "due 28 Dec". */
export const dueText = (bill, today = new Date()) => {
  const days = daysUntil(bill, today);
  if (days < 0) return `was due ${format(bill.due, 'd MMM')}`;
  if (days === 0) return 'due today';
  if (days === 1) return 'due tomorrow';
  return days <= SOON ? `due in ${days} days` : `due ${format(bill.due, 'd MMM')}`;
};

/** The unpaid bills in two groups: those to be reminded of now (late, or due within days) and those for later. */
export const billReminders = (bills, today = new Date()) => {
  const unpaid = bills.filter((b) => !b.paid);
  return {
    now: unpaid.filter((b) => daysUntil(b, today) <= SOON),
    later: unpaid.filter((b) => daysUntil(b, today) > SOON),
  };
};

export const perDay = ({ perDay: amount, daysLeft }) =>
  `about ₹${Math.floor(amount).toLocaleString('en-IN')} a day for ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`;
