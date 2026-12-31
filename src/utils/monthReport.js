import { endOfMonth, format, isSameMonth, startOfMonth, subMonths } from 'date-fns';

// The sums behind the monthly report, for the page and the PDF. Nothing here reads or writes the database.

/** The exact amount, as on Home: with paise only if there are any. */
export const rupees = (amount) => {
  const value = Math.round((Number(amount) || 0) * 100) / 100;
  const digits = Number.isInteger(value) ? 0 : 2;
  return `${value < 0 ? '-' : ''}₹${Math.abs(value).toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
};

/** An amount for a small place, such as under a bar: 950, 6.5k, 54k, 1.2L. */
export const shortAmount = (amount) => {
  const v = Math.round(Math.abs(amount));
  const sign = amount < 0 && v ? '-' : '';
  if (v >= 99950) return `${sign}${(v / 100000).toFixed(1)}L`;
  if (v >= 9950) return `${sign}${Math.round(v / 1000)}k`;
  if (v >= 1000) return `${sign}${(v / 1000).toFixed(1)}k`;
  return `${sign}${v}`;
};

export const amountOf = (t) => Number(t.amount) || 0;
const sum = (list) => list.reduce((total, t) => total + amountOf(t), 0);

export const isIncome = (t) => t.type === 'income';
/** Only words, kept on a day: { type: 'note', description, date }. It has no amount and counts in no sum. */
export const isNote = (t) => t.type === 'note';
// As on Home: every other record that is not income was spent.
export const isExpense = (t) => !isIncome(t) && !isNote(t);

/** "3 transactions, 1 note". Without notes only the first part. */
export const countText = (entries) => {
  const notes = entries.filter(isNote).length;
  const others = entries.length - notes;
  return [
    (others > 0 || !notes) && `${others} transaction${others === 1 ? '' : 's'}`,
    notes > 0 && `${notes} note${notes === 1 ? '' : 's'}`,
  ].filter(Boolean).join(', ');
};

export const ofMonth = (transactions, month) => transactions.filter((t) => isSameMonth(new Date(t.date), month));

const clean = (name) => String(name || '').replace(/\s+/g, ' ').trim();
const categoryOf = (t) => clean(t.category) || 'Others';
const subcategoryOf = (t) => clean(t.subCategory);
// Bills is a catch-all (rent, electricity, fees), so what changed there is told by the bill.
const changeNameOf = (t) => (categoryOf(t) === 'Bills' && subcategoryOf(t)) || categoryOf(t);

/** [{ name, amount, list }], largest first. "Rent" and "rent " are one, under the spelling that is used most. */
const groupBy = (transactions, nameOf) => {
  const groups = new Map();
  transactions.forEach((t) => {
    const name = nameOf(t);
    const key = name.toLowerCase();
    if (!groups.has(key)) groups.set(key, { key, spellings: {}, list: [] });
    const group = groups.get(key);
    group.spellings[name] = (group.spellings[name] || 0) + 1;
    group.list.push(t);
  });
  return [...groups.values()]
    .map(({ key, spellings, list }) => ({
      key,
      name: Object.keys(spellings).sort((a, b) => spellings[b] - spellings[a])[0],
      amount: sum(list),
      list,
    }))
    .filter((group) => group.amount !== 0)
    .sort((a, b) => b.amount - a.amount);
};

/** The subcategories of one category. Empty if none was ever chosen. */
const partsOf = (list) => {
  if (!list.some(subcategoryOf)) return [];
  return groupBy(list, (t) => subcategoryOf(t) || 'No subcategory').map(({ name, amount }) => ({ name, amount }));
};

const perDay = (expenses, month) => {
  const days = Array(endOfMonth(month).getDate()).fill(0);
  expenses.forEach((t) => { days[new Date(t.date).getDate() - 1] += amountOf(t); });
  return days;
};

/** What was spent by the end of each day of the month. */
const runningTotals = (expenses, month) => {
  let total = 0;
  return perDay(expenses, month).map((spent) => { total += spent; return total; });
};

/**
 * One month next to the month before it.
 * While the month is still running, only the same days of both months are compared: 10 days always look cheap
 * next to a whole month.
 */
export const monthReport = (transactions, month, today = new Date()) => {
  const entries = ofMonth(transactions, month);
  const expenses = entries.filter(isExpense);
  const spent = sum(expenses);
  const earned = sum(entries.filter(isIncome));

  const running = isSameMonth(month, today) && today.getDate() < endOfMonth(today).getDate();
  const started = startOfMonth(month) <= today;
  const comparable = (t) => !running || new Date(t.date).getDate() <= today.getDate();

  const expensesBefore = ofMonth(transactions, subMonths(month, 1)).filter(isExpense);
  const compared = started && expensesBefore.length > 0;
  const now = expenses.filter(comparable);
  const before = compared ? expensesBefore.filter(comparable) : [];
  const change = compared ? sum(now) - sum(before) : null;

  const amounts = (list, nameOf) => new Map(groupBy(list, nameOf).map((group) => [group.key, group]));
  const categoriesNow = amounts(now, categoryOf);
  const categoriesBefore = amounts(before, categoryOf);

  const items = groupBy(expenses, categoryOf).map(({ key, name, amount, list }) => ({
    name,
    amount,
    share: spent > 0 ? (amount / spent) * 100 : 0,
    isNew: compared && !categoriesBefore.has(key),
    change: compared ? (categoriesNow.get(key)?.amount || 0) - (categoriesBefore.get(key)?.amount || 0) : null,
    parts: partsOf(list),
    entries: [...list].sort((a, b) => new Date(b.date) - new Date(a.date)),
  }));

  // What was paid by now in the month before, and not in this one.
  const spentOn = amounts(expenses, changeNameOf);
  const spentOnNow = amounts(now, changeNameOf);
  const spentOnBefore = amounts(before, changeNameOf);
  const gone = [...spentOnBefore.values()].filter(({ key }) => !spentOn.has(key)).map(({ name, amount }) => ({ name, amount }));

  // What went up and down, the largest change first.
  const changes = [...new Map([...spentOnBefore, ...spentOnNow]).values()]
    .map(({ key, name }) => {
      const was = spentOnBefore.get(key)?.amount || 0;
      const is = spentOnNow.get(key)?.amount || 0;
      return { name, was, is, change: is - was };
    })
    .filter((c) => compared && Math.abs(c.change) >= 1)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  // What explains the difference best: the largest change in the same direction.
  const biggest = changes.find((c) => change && (c.change > 0) === (change > 0));

  return {
    month,
    previousName: format(subMonths(month, 1), 'MMMM'),
    comparedUntil: running ? Math.min(today.getDate(), endOfMonth(subMonths(month, 1)).getDate()) : null,
    entries,
    spent,
    earned,
    saved: earned - spent,
    running,
    items,
    gone,
    change,
    changes,
    biggest,
    spentBefore: compared ? sum(expensesBefore) : null, // the whole month
    daysPassed: running ? today.getDate() : endOfMonth(month).getDate(),
    totals: runningTotals(expenses, month),
    totalsBefore: compared ? runningTotals(expensesBefore, subMonths(month, 1)) : null,
  };
};

/** "₹500 more", "₹500 less" or "the same". In whole rupees: this is to get an idea, not to add up. */
export const moreOrLess = (change) =>
  (Math.abs(change) < 1 ? 'the same' : `${rupees(Math.round(Math.abs(change)))} ${change > 0 ? 'more' : 'less'}`);

/** The comparison in one sentence. */
export const comparisonText = ({ change, comparedUntil, previousName }) => {
  if (change === null) return `Nothing in ${previousName} to compare with`;
  const text = `${moreOrLess(change)} ${Math.abs(change) < 1 ? 'as' : 'than'} ${comparedUntil ? `by ${comparedUntil}` : 'in'} ${previousName}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** What one item is of the whole, and how it changed. */
export const itemText = ({ share, change, isNew }, previousName) => {
  const part = `${share > 0 && share < 1 ? 'Under 1' : Math.round(share)}%`;
  if (change === null) return part;
  if (isNew) return `${part}, none in ${previousName}`;
  return `${part}, ${moreOrLess(change)}${Math.abs(change) < 1 ? ` as in ${previousName}` : ''}`;
};

/** What the month before had and this one has not. */
export const goneText = ({ gone, running, previousName }) =>
  (gone.length ? `${running ? 'Not yet this month' : 'Not this month'}: ${gone.map((g) => `${g.name} (${rupees(g.amount)} in ${previousName})`).join(', ')}` : '');

/** The entries by day, first day first: [{ date, spent, entries }]. */
export const entriesPerDay = (report) => {
  const days = new Map();
  [...report.entries].sort((a, b) => new Date(a.date) - new Date(b.date)).forEach((t) => {
    const date = new Date(t.date);
    if (!days.has(date.getDate())) days.set(date.getDate(), { date, entries: [] });
    days.get(date.getDate()).entries.push(t);
  });
  return [...days.values()].map((day) => ({ ...day, spent: sum(day.entries.filter(isExpense)) }));
};

/** Money spent on each day of the month. */
export const spentPerDay = (report) => perDay(report.entries.filter(isExpense), report.month);

/** The totals to draw for this month: until today, or until the last entry if that is later. */
export const totalsSoFar = (report) => {
  const last = Math.max(0, ...spentPerDay(report).map((spent, i) => (spent ? i + 1 : 0)));
  return report.totals.slice(0, Math.max(report.daysPassed, last));
};

/** A few numbers that describe the month: [{ label, value, note }]. */
export const keyFigures = (report) => {
  if (!(report.spent > 0)) return [];
  const days = spentPerDay(report);
  const most = Math.max(...days);
  const passed = days.slice(0, report.daysPassed);
  const without = passed.filter((spent) => spent === 0).length;
  const [top] = report.items;
  return [
    { label: 'Average a day', value: rupees(Math.round(report.spent / report.daysPassed)), note: `Over ${report.daysPassed} ${report.daysPassed === 1 ? 'day' : 'days'}` },
    { label: 'Highest day', value: rupees(most), note: format(new Date(report.month.getFullYear(), report.month.getMonth(), days.indexOf(most) + 1), 'EEEE, d MMMM') },
    { label: 'Largest category', value: top.name, note: `${Math.round(top.share)}% of all spending` },
    { label: 'Days without spending', value: String(without), note: `Of ${report.daysPassed} ${report.daysPassed === 1 ? 'day' : 'days'}` },
  ];
};

/** What part of the earned money was spent, in words. Empty without income or spending. */
export const usedText = ({ earned, spent, saved }) => {
  if (!(earned > 0 && spent > 0)) return '';
  if (saved < 0) return `Spent ${rupees(-saved)} more than earned`;
  const part = (spent / earned) * 100;
  return `${part > 0 && part < 1 ? 'Under 1' : Math.min(part < 100 ? 99 : 100, Math.round(part))}% of the earned money is spent`;
};

/** The largest single expenses. */
export const largestExpenses = (report, count = 5) =>
  report.entries.filter((t) => isExpense(t) && amountOf(t) > 0).sort((a, b) => amountOf(b) - amountOf(a)).slice(0, count);

/** The diary: the days of the month with notes, first day first: [{ date, entries }]. */
export const diaryOf = (report) => entriesPerDay({ entries: report.entries.filter(isNote) });

/** "5 notes on 3 days". */
export const diaryText = (diary) => {
  const notes = diary.reduce((count, day) => count + day.entries.length, 0);
  return `${notes} ${notes === 1 ? 'note' : 'notes'} on ${diary.length} ${diary.length === 1 ? 'day' : 'days'}`;
};

/** Earned and spent in each of the last `count` months, `month` being the last. */
export const lastMonths = (transactions, month, count = 12) =>
  Array.from({ length: count }, (_, i) => {
    const start = startOfMonth(subMonths(month, count - 1 - i));
    const list = ofMonth(transactions, start);
    return { start, spent: sum(list.filter(isExpense)), earned: sum(list.filter(isIncome)), recorded: list.some((t) => !isNote(t)) };
  });

/** The finished months before the last one, as a yardstick: "₹58,200 a month on average from July to November". */
export const averageText = (months) => {
  const before = months.slice(0, -1).filter((m) => m.recorded);
  if (before.length < 2) return '';
  const average = before.reduce((total, m) => total + m.spent, 0) / before.length;
  return `${rupees(Math.round(average))} a month on average from ${format(before[0].start, 'MMMM')} to ${format(before[before.length - 1].start, 'MMMM')}`;
};

/** "Rent, note", with the category in front unless it is known already. */
export const entryName = (t, category) => isNote(t) ? 'Note' : [category ? '' : categoryOf(t), subcategoryOf(t)].filter(Boolean).join(', ');
