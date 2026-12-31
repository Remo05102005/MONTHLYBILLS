import { endOfMonth, format, isSameMonth, parseISO, startOfMonth } from 'date-fns';

/**
 * The pages of a month in the book: one for every day, also for one without records, up to today. A record on a
 * later day has its page too. `groups` are the days of monthView, `spentSoFar` is the expense of the month up to that day.
 */
export const bookPages = (groups, month, today = new Date()) => {
  const byDate = new Map(groups.map((day) => [day.date, day]));
  const lastUsed = groups.reduce((last, day) => Math.max(last, parseISO(day.date).getDate()), 1);
  const start = startOfMonth(month);
  const length = endOfMonth(month).getDate();
  const last = isSameMonth(month, today) ? Math.max(today.getDate(), lastUsed) : start > today ? lastUsed : length;
  let spentSoFar = 0;
  return Array.from({ length: last }, (_, i) => {
    const date = format(new Date(start.getFullYear(), start.getMonth(), i + 1), 'yyyy-MM-dd');
    const day = byDate.get(date) || { date, transactions: [], dayIncome: 0, dayExpense: 0 };
    spentSoFar += day.dayExpense;
    return { ...day, spentSoFar };
  });
};
