import { endOfMonth, format, isSameMonth, startOfMonth, subMonths } from 'date-fns';

// The sums behind the monthly report, for the page and the PDF. Nothing here reads or writes the database.

export const rupees = (amount) => `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;

export const amountOf = (t) => Number(t.amount) || 0;
const sum = (list) => list.reduce((total, t) => total + amountOf(t), 0);

// As on Home: everything that is not income was spent.
export const isIncome = (t) => t.type === 'income';

/** Bills is a catch-all (rent, electricity, fees), so each bill stands under its own name. */
export const labelOf = (t) => (t.category === 'Bills' && t.subCategory ? t.subCategory : t.category || 'Others');

export const ofMonth = (transactions, month) => transactions.filter((t) => isSameMonth(new Date(t.date), month));

const groupByLabel = (expenses) => {
  const groups = {};
  expenses.forEach((t) => { (groups[labelOf(t)] = groups[labelOf(t)] || []).push(t); });
  return groups;
};

/**
 * One month next to the month before it.
 * While the month is still running, only the same days of both months are compared: 10 days always look cheap
 * next to a whole month.
 */
export const monthReport = (transactions, month, today = new Date()) => {
  const entries = ofMonth(transactions, month);
  const expenses = entries.filter((t) => !isIncome(t));
  const spent = sum(expenses);
  const earned = sum(entries.filter(isIncome));

  const running = isSameMonth(month, today) && today.getDate() < endOfMonth(today).getDate();
  const started = startOfMonth(month) <= today;
  const comparable = (t) => !running || new Date(t.date).getDate() <= today.getDate();

  const expensesBefore = ofMonth(transactions, subMonths(month, 1)).filter((t) => !isIncome(t));
  const compared = started && expensesBefore.length > 0;
  const now = groupByLabel(expenses.filter(comparable));
  const before = groupByLabel(compared ? expensesBefore.filter(comparable) : []);
  const changeOf = (name) => sum(now[name] || []) - sum(before[name] || []);

  const items = Object.entries(groupByLabel(expenses))
    .map(([name, list]) => {
      const amount = sum(list);
      return {
        name,
        amount,
        share: spent > 0 ? (amount / spent) * 100 : 0,
        isNew: compared && !before[name],
        change: compared ? changeOf(name) : null,
        entries: [...list].sort((a, b) => new Date(b.date) - new Date(a.date)),
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const gone = Object.keys(before)
    .filter((name) => !items.some((item) => item.name === name))
    .map((name) => ({ name, amount: sum(before[name]) }))
    .sort((a, b) => b.amount - a.amount);

  const change = compared ? sum(expenses.filter(comparable)) - sum(expensesBefore.filter(comparable)) : null;
  // What explains the difference best: the largest change in the same direction.
  const [biggest] = Object.keys({ ...now, ...before })
    .map((name) => ({ name, change: changeOf(name) }))
    .filter((c) => change && Math.abs(c.change) >= 1 && (c.change > 0) === (change > 0))
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));

  return {
    month,
    previousName: format(subMonths(month, 1), 'MMMM'),
    entries,
    spent,
    earned,
    saved: earned - spent,
    running,
    items,
    gone,
    change,
    biggest: compared ? biggest : undefined,
  };
};

/** "₹500 more", "₹500 less" or "the same". `money` writes the amount, because the PDF cannot draw ₹. */
export const moreOrLess = (change, money) =>
  (Math.abs(change) < 1 ? 'the same' : `${money(Math.abs(change))} ${change > 0 ? 'more' : 'less'}`);

/** The comparison in one sentence. */
export const comparisonText = ({ change, running, previousName }, money) => {
  if (change === null) return `Nothing in ${previousName} to compare with`;
  const than = Math.abs(change) < 1 ? 'as' : 'than';
  const text = `${moreOrLess(change, money)} ${than} ${running ? 'at this point in ' : 'in '}${previousName}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** What one item is of the whole, and how it changed. */
export const itemText = ({ share, change, isNew }, previousName, money) => {
  const part = `${share > 0 && share < 1 ? 'Under 1' : Math.round(share)}%`;
  if (change === null) return part;
  if (isNew) return `${part}, none in ${previousName}`;
  return `${part}, ${moreOrLess(change, money)}${Math.abs(change) < 1 ? ` as ${previousName}` : ''}`;
};

/** Money spent on each day of the month. */
export const spentPerDay = (report) => {
  const days = Array(endOfMonth(report.month).getDate()).fill(0);
  report.entries.filter((t) => !isIncome(t)).forEach((t) => { days[new Date(t.date).getDate() - 1] += amountOf(t); });
  return days;
};

/** Money spent in each of the last 12 months, `month` being the last. */
export const spentPerMonth = (transactions, month) =>
  Array.from({ length: 12 }, (_, i) => {
    const start = startOfMonth(subMonths(month, 11 - i));
    const list = ofMonth(transactions, start);
    return { start, spent: sum(list.filter((t) => !isIncome(t))), recorded: list.length > 0 };
  });
