import { eachDayOfInterval, endOfMonth, format, startOfMonth } from 'date-fns';
import { amountOf, isIncome, isNote } from '../utils/monthReport';

// Everything Home shows of one month, worked out in one pass. Nothing here reads or writes the database.

const summaryOf = (days, today) => {
  const income = days.reduce((sum, day) => sum + day.income, 0);
  const expenses = days.reduce((sum, day) => sum + day.expense, 0);
  const savings = income - expenses;
  const endOfToday = new Date(today);
  endOfToday.setHours(23, 59, 59, 999);
  // The average counts every day so far, also those without an expense, and not the days still to come.
  const daysSoFar = days.filter((day) => day.date <= endOfToday).length;
  return {
    income,
    expenses,
    savings,
    // Without income, any expense is a total loss and not 0%.
    savingsRate: income > 0 ? (savings / income) * 100 : (expenses > 0 ? -100 : 0),
    avgDailyExpense: daysSoFar > 0 ? expenses / daysSoFar : 0,
    maxDailyExpense: Math.max(...days.map((day) => day.expense), 0),
    activeDays: days.filter((day) => day.expense > 0).length,
  };
};

// The rows of the list, kept for as long as their record is. A row that stays the same object is not drawn again.
const rows = new WeakMap();
const rowOf = (record, cumulativeSum) => {
  if (rows.get(record)?.cumulativeSum !== cumulativeSum) rows.set(record, { ...record, cumulativeSum });
  return rows.get(record);
};

/**
 * entries     the month's records, in the order they came. One without a usable date is in no month.
 * statistics  the sums of the month
 * groups      the days with records for the list, newest first. Each record knows the balance of the month up to it.
 * spentPerDay the expense of every day of the month
 * parts       the expense of every category, largest first
 * chart       the days with an income or an expense for the chart, oldest first
 */
export const monthView = (transactions, month, today = new Date()) => {
  const start = startOfMonth(month).getTime();
  const end = endOfMonth(month).getTime();
  const days = eachDayOfInterval({ start, end }).map((date) => ({ date, income: 0, expense: 0, transactions: [], sums: 0 }));

  // Reading a date is the slow part, so each one is read once.
  const dated = [];
  transactions.forEach((t) => {
    const date = new Date(t.date);
    const time = date.getTime();
    if (time >= start && time <= end) dated.push({ t, time, day: days[date.getDate() - 1] });
  });

  const byCategory = new Map();
  let balance = 0;
  [...dated].sort((a, b) => a.time - b.time).forEach(({ t, day }) => {
    if (!isNote(t)) {
      const amount = amountOf(t);
      if (isIncome(t)) day.income += amount;
      else {
        day.expense += amount;
        const name = t.category || 'Others';
        byCategory.set(name, (byCategory.get(name) || 0) + amount);
      }
      balance += isIncome(t) ? amount : -amount;
      day.sums += 1; // the records with an amount
    }
    day.transactions.push(rowOf(t, balance));
  });

  const used = days.filter((day) => day.transactions.length > 0).map((day) => ({ ...day, key: format(day.date, 'yyyy-MM-dd') }));
  return {
    entries: dated.map(({ t }) => t),
    statistics: summaryOf(days, today),
    groups: used.map((day) => ({ date: day.key, transactions: day.transactions, dayIncome: day.income, dayExpense: day.expense })).reverse(),
    spentPerDay: days.map((day) => day.expense),
    parts: [...byCategory].map(([name, amount]) => ({ name, amount })).filter((part) => part.amount > 0).sort((a, b) => b.amount - a.amount),
    chart: used.filter((day) => day.sums > 0).map((day) => ({
      date: day.key.slice(8), fullDate: day.key, expense: day.expense, income: day.income, transactions: day.sums,
    })),
  };
};

/** Spent per category and subcategory, largest first: [name, amount]. */
export const spentByCategory = (transactions) => {
  const sums = {};
  transactions.filter((t) => t.type === 'expense').forEach((t) => {
    const name = t.subCategory ? `${t.category} - ${t.subCategory}` : t.category;
    sums[name] = (sums[name] || 0) + amountOf(t);
  });
  return Object.entries(sums).sort(([, a], [, b]) => b - a);
};
