import { addMonths, differenceInCalendarDays, endOfDay, format, getDay, startOfDay, startOfMonth, startOfWeek, subDays, subMonths } from 'date-fns';
import { expenseCategories } from '../constants/categories';
import { getCustomSubcategories, renameCustomSubcategory, saveCustomSubcategory } from '../firebase/customSubcategories';
import { addTransactionToDB, fetchTransactionsByDateRange, fetchTransactionsForMonth, updateTransactionInDB } from '../firebase/transactions';
import { syncWidgets } from '../firebase/widget';
import { getMonthYearPath } from '../utils/transactionPathUtils';
import { calculate } from './calculate';
import overallNoteTools from './overallNotes';
import {
  amountOf, daysOf, isExpense, isIncome, isNote, period, read, round, rupees, same, saveAll, toAmount, toDay, toText, total, write,
} from './toolParts';

// What the assistant can do. Each tool has a description for the model, which picks by itself.
//   run(args, context)  reads, and may run freely
//   about(args), found(result)  a few words for the person on what is read and what came out
//   prepare(args)       checks a change and returns { title, lines, done, save, fields }; the app saves it only after a yes
//                       fields can be edited on the card, and then prepare checks everything again. A name is that of the
//                       parameter, or records.0.amount inside a list. group names the record it belongs to
// There is no tool that deletes, on purpose.
// The model sees totals and a few records, never all of them. What was found stays in the app under a result_id,
// and the tools in outputs.js show it from there.
// Only for expenses, income and notes (those of a day here, the overall ones in overallNotes.js): the person wants no tools for to-dos or weight.
// A note is a record with only words. The tools for money never see one: load() keeps them apart.

const INCOME_CATEGORIES = ['Salary', 'Others'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MAX_AT_ONCE = 20;
const MAX_NOTE = 5000;

const GROUPS = {
  category: (t) => t.category || 'Others',
  subcategory: (t) => (t.subCategory ? `${t.category} - ${t.subCategory}` : t.category || 'Others'),
  month: (t) => format(new Date(t.date), 'yyyy-MM'),
  week: (t) => `week of ${format(startOfWeek(new Date(t.date), { weekStartsOn: 1 }), 'yyyy-MM-dd')}`,
  day: (t) => format(new Date(t.date), 'yyyy-MM-dd'),
  year: (t) => format(new Date(t.date), 'yyyy'),
  note: (t) => toText(t.description, 60).toLowerCase() || 'no note',
  weekday: (t) => WEEKDAYS[getDay(new Date(t.date))],
};

const filters = {
  type: { type: 'string', enum: ['expense', 'income'], description: 'Leave out for both' },
  category: { type: 'string', description: 'Category name, or several with commas between: Milk, Eggs' },
  subcategory: { type: 'string', description: 'Exact subcategory name' },
  text: { type: 'string', description: 'Words to look for in the note, category or subcategory. Commas between alternatives, with other spellings: petrol, diesel, fuel' },
  leave_out: { type: 'string', description: 'Categories or subcategories that must not count, with commas between: Rent, Fees' },
  min_amount: { type: 'number' },
  max_amount: { type: 'number' },
};

const { type: _type, ...withoutType } = filters; // for tools that only look at expenses

const NEW_RECORD = {
  type: { type: 'string', enum: ['expense', 'income'] },
  amount: { type: 'number', description: 'Rupees' },
  category: { type: 'string', description: `For an expense: ${Object.keys(expenseCategories).join(', ')}. For income: ${INCOME_CATEGORIES.join(', ')}` },
  subcategory: { type: 'string', description: 'Needed for Petrol, Bills and Others. For Others, a few words on what it was' },
  note: { type: 'string' },
  date: { type: 'string', description: 'YYYY-MM-DD. Today if left out' },
};

const ONE_RECORD = {
  id: { type: 'string' },
  current_date: { type: 'string', description: 'The date the record has now, from find_transactions' },
};
const CHANGES = {
  amount: { type: 'number' },
  category: { type: 'string' },
  subcategory: { type: 'string' },
  note: { type: 'string', description: 'The new note. Empty text removes it' },
  date: { type: 'string', description: 'The new date, YYYY-MM-DD' },
};

const BY_TIME = ['month', 'week', 'day', 'year'];

const listOf = (names) => String(names || '').split(',').map((name) => name.trim()).filter(Boolean);
const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : undefined);

// Nothing found is often only the wrong word. This tells the model what there is instead.
const hintFor = (list, inPeriod) => {
  if (list.length || !inPeriod.length) return {};
  const used = [...new Set(inPeriod.map(GROUPS.subcategory))].slice(0, 40).join(', ');
  return { hint: `Nothing matches, but the period has ${inPeriod.length} other records, in: ${used}. Perhaps try other words` };
};

const getMonthsIn = (args) => {
  const end = toDay(args.end_date, 'end_date');
  const months = [];
  for (let day = startOfMonth(toDay(args.start_date, 'start_date')); day <= end; day = addMonths(day, 1)) months.push(format(day, 'yyyy-MM'));
  return months;
};

const shortDay = (t) => format(new Date(t.date), 'd MMM yyyy');

const describe = (t) => [
  { label: 'Type', value: isIncome(t) ? 'Income' : 'Expense' },
  { label: 'Amount', value: rupees(t.amount) },
  { label: 'Category', value: t.subCategory ? `${t.category} - ${t.subCategory}` : t.category },
  { label: 'Date', value: format(new Date(t.date), 'd MMM yyyy') },
  ...(t.description ? [{ label: 'Note', value: t.description }] : []),
];

const changedLines = ({ before, record }) => {
  const old = describe({ ...before, amount: amountOf(before) });
  const lines = describe(record).map((line) => {
    const was = old.find((o) => o.label === line.label)?.value;
    return was === line.value ? line : { ...line, was: was || 'empty' };
  });
  if (before.description && !record.description) lines.push({ label: 'Note', value: 'empty', was: before.description });
  return lines;
};

const periodOf = (args) => [
  daysOf(args),
  toText(args.subcategory || args.category, 40),
  args.text && `"${toText(args.text, 40)}"`,
  args.leave_out && `without ${toText(args.leave_out, 40)}`,
].filter(Boolean).join(', ');
const entries = (count, spent, earned) => [
  count === 1 ? '1 entry' : `${count.toLocaleString('en-IN')} entries`,
  spent > 0 && `${rupees(spent)} spent`,
  earned > 0 && `${rupees(earned)} income`,
].filter(Boolean).join(', ');

// One record as the model reads it.
const forModel = (t) => ({
  id: t.id,
  date: format(new Date(t.date), 'yyyy-MM-dd'),
  type: isIncome(t) ? 'income' : 'expense',
  amount: amountOf(t),
  category: t.category,
  subcategory: t.subCategory,
  note: toText(t.description, 200) || undefined,
});

// One record as show_records shows it.
const shown = (t) => ({
  date: format(new Date(t.date), 'yyyy-MM-dd'),
  name: t.subCategory ? `${t.category} - ${t.subCategory}` : t.category || 'Others',
  amount: amountOf(t),
  income: isIncome(t),
  note: toText(t.description, 200),
});

// A text that is too long is refused, never cut: the end of what they wrote would be lost.
const noteText = (value) => {
  const words = String(value ?? '').trim();
  if (!words) throw new Error('The note is empty');
  if (words.length > MAX_NOTE) throw new Error(`A note can have at most ${MAX_NOTE} letters`);
  return words;
};
const noteLines = (t) => [{ label: 'Note', value: t.description || '' }, { label: 'Date', value: shortDay(t) }];
const noteFields = (t) => [
  { name: 'text', label: 'Note', kind: 'long', value: t.description, max: MAX_NOTE },
  { name: 'date', label: 'Date', kind: 'date', value: GROUPS.day(t) },
];

export default function makeTools({ uid, onChange = () => {}, now = () => new Date() }) {
  const load = async (args) => {
    const start = startOfDay(toDay(args.start_date, 'start_date'));
    const end = endOfDay(toDay(args.end_date, 'end_date'));
    if (start > end) throw new Error('start_date must not be after end_date');
    if (end - start > 6 * 366 * 86400000) throw new Error('Ask for at most 6 years at once');
    const records = await read(fetchTransactionsByDateRange(uid, start, end));
    const all = Object.entries(records || {})
      .map(([id, t]) => ({ ...t, id }))
      .filter((t) => new Date(t.date) >= start && new Date(t.date) <= end);
    const inPeriod = all.filter((t) => !isNote(t));

    const wanted = listOf(args.category);
    const known = [...Object.keys(expenseCategories), ...INCOME_CATEGORIES];
    // A category that does not exist must not look like "nothing was spent".
    const strange = wanted.find((name) => ![...known, ...inPeriod.map((t) => t.category)].some((k) => same(k, name)));
    if (strange) throw new Error(`There is no category ${strange}. The categories are: ${known.join(', ')}. Or search with text`);
    const alternatives = listOf(args.text).map((words) => words.toLowerCase().split(/\s+/));

    const without = listOf(args.leave_out);
    const hasWords = (words) => !alternatives.length || alternatives.some((some) => some.every((word) => words.includes(word)));

    const list = inPeriod.filter((t) => {
      const words = `${t.description || ''} ${t.category || ''} ${t.subCategory || ''}`.toLowerCase();
      return (!args.type || (args.type === 'income') === isIncome(t))
        && (!wanted.length || wanted.some((name) => same(t.category || 'Others', name)))
        && (!args.subcategory || same(t.subCategory, args.subcategory))
        && hasWords(words)
        && !without.some((name) => same(t.category || 'Others', name) || same(t.subCategory, name))
        && (args.min_amount == null || amountOf(t) >= args.min_amount)
        && (args.max_amount == null || amountOf(t) <= args.max_amount);
    });
    const notes = all.filter((t) => isNote(t) && hasWords(String(t.description || '').toLowerCase()));
    return { list, notes, hint: hintFor(list, inPeriod) };
  };

  const summarize = (list, groupBy) => {
    const income = total(list.filter(isIncome));
    const expenses = total(list.filter(isExpense));
    const result = { expenses, income, income_minus_expenses: round(income - expenses), count: list.length };
    const nameOf = Object.hasOwn(GROUPS, groupBy || '') && GROUPS[groupBy];
    if (!nameOf) return result;
    const groups = new Map();
    list.forEach((t) => {
      const name = nameOf(t);
      const group = groups.get(name) || { name, expenses: 0, income: 0, count: 0 };
      group[isIncome(t) ? 'income' : 'expenses'] += amountOf(t);
      group.count += 1;
      groups.set(name, group);
    });
    const sorted = [...groups.values()]
      .map((g) => ({ ...g, expenses: round(g.expenses), income: round(g.income) }))
      .sort((a, b) => (BY_TIME.includes(groupBy) ? a.name.localeCompare(b.name) : b.expenses + b.income - a.expenses - a.income));
    return { ...result, groups: sorted };
  };

  // Days of the period that have been lived so far, for the average a day.
  const daysSoFar = (args) => {
    const start = toDay(args.start_date, 'start_date');
    const end = toDay(args.end_date, 'end_date');
    return differenceInCalendarDays(start <= now() && now() < end ? now() : end, start) + 1;
  };

  const subcategoriesOf = async (category) => {
    const custom = await read(getCustomSubcategories(uid, category));
    return [...new Set([...(expenseCategories[category] || []), ...custom.map((s) => s.name)])];
  };

  const toExpenseCategory = (wanted) => {
    const names = Object.keys(expenseCategories);
    const category = names.find((name) => same(name, wanted));
    if (!category) throw new Error(`category must be one of: ${names.join(', ')}`);
    return category;
  };

  // The same rules as the add form.
  const checkCategory = async (type, wanted, wantedSub) => {
    const names = type === 'income' ? INCOME_CATEGORIES : Object.keys(expenseCategories);
    const category = names.find((name) => same(name, wanted));
    if (!category) throw new Error(`category must be one of: ${names.join(', ')}`);
    const subs = await subcategoriesOf(category);
    const given = toText(wantedSub, 100);
    const known = subs.find((name) => same(name, given));
    if (known) return { category, subCategory: known };
    if (category === 'Others') {
      if (!given) throw new Error('Others needs a subcategory: a few words on what it was for');
      return { category, subCategory: given };
    }
    if (given || subs.length) {
      throw new Error(subs.length ? `subcategory for ${category} must be one of: ${subs.join(', ')}. Another name goes in the note, or add_subcategory makes it` : `${category} has no subcategories. Put it in the note instead`);
    }
    return { category };
  };

  // That day, at the present time of day, as in the add form.
  const dateFor = (value) => {
    const moment = now();
    if (value === '') throw new Error('Choose a date'); // emptied on the card: not silently today
    if (!value) return moment.toISOString();
    const day = toDay(value, 'date');
    day.setHours(moment.getHours(), moment.getMinutes(), moment.getSeconds());
    return day.toISOString();
  };

  // What the person can correct on the card.
  const editable = (record, { path = '', group } = {}) => [
    { name: 'amount', label: 'Amount (₹)', kind: 'amount', value: String(record.amount) },
    { name: 'category', label: 'Category', kind: 'choice', value: record.category || '', options: isIncome(record) ? INCOME_CATEGORIES : Object.keys(expenseCategories) },
    { name: 'subcategory', label: 'Subcategory', kind: 'choice', value: record.subCategory || '', dependsOn: `${path}category`, options: subcategoriesOf, freeFor: 'Others' },
    { name: 'note', label: 'Note', kind: 'text', value: record.description || '' },
    { name: 'date', label: 'Date', kind: 'date', value: format(new Date(record.date), 'yyyy-MM-dd') },
  ].map((field) => ({ ...field, name: path + field.name, ...(group && { group }) }));
  const editableList = (changes) => changes.flatMap(({ record }, i) => editable(record, { path: `records.${i}.`, group: `${i + 1}. ${GROUPS.subcategory(record)}, ${rupees(amountOf(record))}` }));

  const prepareNew = async (args) => {
    const type = args.type === 'income' ? 'income' : 'expense';
    const record = {
      type,
      ...(await checkCategory(type, args.category, args.subcategory)),
      amount: toAmount(args.amount),
      ...(toText(args.note, 200) && { description: toText(args.note, 200) }),
      date: dateFor(args.date),
    };
    return {
      record,
      done: `${rupees(record.amount)} ${record.subCategory || record.category}`,
      save: () => write(addTransactionToDB(uid, record)),
    };
  };

  const prepareChange = async (args) => {
    const month = getMonthYearPath(toDay(args.current_date, 'current_date'));
    const records = (await read(fetchTransactionsForMonth(uid, month))) || {};
    const before = Object.hasOwn(records, args.id || '') && records[args.id];
    if (!before) throw new Error('There is no such record. Look it up with find_transactions');
    if (isNote(before)) throw new Error('This is a day note, without an amount or a category. Use change_note');

    // Edited in the app, a record from the phone widget loses its widgetToken: see updateTransactionInDB.
    const { widgetToken, ...record } = before;
    record.amount = amountOf(before);
    if (args.amount != null) record.amount = toAmount(args.amount);
    if (args.category != null || args.subcategory != null) {
      const category = args.category ?? before.category;
      const keepSub = same(category, before.category) ? before.subCategory : undefined;
      const checked = await checkCategory(isIncome(before) ? 'income' : 'expense', category, args.subcategory ?? keepSub);
      delete record.subCategory;
      Object.assign(record, checked);
    }
    if (args.note != null) {
      delete record.description;
      if (toText(args.note, 200)) record.description = toText(args.note, 200);
    }
    if (args.date && args.date !== format(new Date(before.date), 'yyyy-MM-dd')) record.date = dateFor(args.date);
    return {
      id: args.id,
      before,
      record,
      done: `the change to ${rupees(record.amount)} ${record.subCategory || record.category}`,
      save: () => write(updateTransactionInDB(uid, args.id, record, month)),
    };
  };

  // Checks every record of a list. A mistake names its place in the list, so that the model can correct that one.
  const each = async (records, check) => {
    if (!Array.isArray(records) || records.length < 2 || records.length > MAX_AT_ONCE) {
      throw new Error(`records must be a list of 2 to ${MAX_AT_ONCE}. For one there is a tool of its own, and more go in several calls`);
    }
    const results = await Promise.allSettled(records.map((record) => check(record || {})));
    const mistakes = results.flatMap((r, i) => (r.status === 'rejected' ? [`Record ${i + 1}: ${r.reason.message}`] : []));
    if (mistakes.length) throw new Error(mistakes.join('. '));
    return results.map((r) => r.value);
  };

  return [
    {
      label: 'Adding up your records',
      about: periodOf,
      found: (r) => entries(r.count, r.expenses, r.income),
      declaration: {
        name: 'summarize_transactions',
        description: 'Totals of expenses and income in a period, with optional groups. Use it for how much, averages, shares, trends and savings.',
        parameters: {
          type: 'object',
          properties: { ...period, ...filters, group_by: { type: 'string', enum: Object.keys(GROUPS) } },
          required: ['start_date', 'end_date'],
        },
      },
      run: async (args, context) => {
        const { list, hint } = await load(args);
        const { groups, ...result } = summarize(list, args.group_by);
        const days = daysSoFar(args);
        const answer = {
          result_id: context.keep({ ...result, ...(groups && { groups }) }),
          ...result,
          days_so_far: days,
          expenses_a_day: round(result.expenses / days),
          ...hint,
        };
        if (!groups) return answer;
        return {
          ...answer,
          groups: groups.slice(0, 40).map((g) => ({ ...g, ...(!BY_TIME.includes(args.group_by) && { percent_of_expenses: percent(g.expenses, result.expenses) }) })),
          ...(groups.length > 40 && { groups_left_out: groups.length - 40 }),
        };
      },
    },
    {
      label: 'Comparing two periods',
      about: (args) => `${periodOf(args)}, and ${daysOf({ start_date: args.before_start_date, end_date: args.before_end_date })}`,
      found: (r) => (r.expenses_change ? `${rupees(Math.abs(r.expenses_change))} ${r.expenses_change > 0 ? 'more' : 'less'} spent` : 'the same spent'),
      declaration: {
        name: 'compare_periods',
        description: 'Works out what changed between two periods: the totals, and each category or subcategory with its difference, the largest change first. Use it for compare, more or less than before, and why it went up. For a month that is not over, give the same days of both months.',
        parameters: {
          type: 'object',
          properties: {
            ...period,
            before_start_date: { type: 'string', description: 'First day of the earlier period, YYYY-MM-DD' },
            before_end_date: { type: 'string', description: 'Last day of the earlier period, included, YYYY-MM-DD' },
            ...filters,
            group_by: { type: 'string', enum: ['category', 'subcategory'], description: 'category if left out' },
          },
          required: ['start_date', 'end_date', 'before_start_date', 'before_end_date'],
        },
      },
      run: async (args, context) => {
        const earlier = { ...args, start_date: args.before_start_date, end_date: args.before_end_date };
        const by = args.group_by === 'subcategory' ? 'subcategory' : 'category';
        const [current, past] = await Promise.all([load(args), load(earlier)]);
        const [after, before] = [summarize(current.list, by), summarize(past.list, by)];
        const names = [...new Set([...after.groups, ...before.groups].map((g) => g.name))];
        const none = { expenses: 0, income: 0 };
        const changes = names.map((name) => {
          const is = after.groups.find((g) => g.name === name) || none;
          const was = before.groups.find((g) => g.name === name) || none;
          const field = is.expenses || was.expenses ? 'expenses' : 'income';
          return { name, of: field, was: was[field], is: is[field], change: round(is[field] - was[field]) };
        }).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
        const short = ({ groups, ...totals }, days) => ({ ...totals, days_so_far: days });
        return {
          result_id: context.keep(after),
          compare_result_id: context.keep(before),
          this_period: short(after, daysSoFar(args)),
          earlier_period: short(before, daysSoFar(earlier)),
          expenses_change: round(after.expenses - before.expenses),
          expenses_change_percent: before.expenses > 0 ? Math.round(((after.expenses - before.expenses) / before.expenses) * 1000) / 10 : undefined,
          income_change: round(after.income - before.income),
          changes: changes.slice(0, 25),
          ...(daysSoFar(args) !== daysSoFar(earlier) && { note: 'The periods do not have the same number of days so far' }),
        };
      },
    },
    {
      label: 'Following it over the months',
      about: periodOf,
      found: (r) => `${r.months.length} months`,
      declaration: {
        name: 'spending_trend',
        description: 'Expenses of each category or subcategory month by month, with the average a month. Use it for what is rising or falling, and what is usual.',
        parameters: {
          type: 'object',
          properties: {
            ...period,
            ...withoutType,
            split_by: { type: 'string', enum: ['category', 'subcategory'], description: 'category if left out' },
          },
          required: ['start_date', 'end_date'],
        },
      },
      run: async (args, context) => {
        const { list, hint } = await load({ ...args, type: 'expense' });
        const months = getMonthsIn(args);
        const { groups: byMonth, ...totals } = summarize(list, 'month');
        const { groups } = summarize(list, args.split_by === 'subcategory' ? 'subcategory' : 'category');
        const nameOf = GROUPS[args.split_by === 'subcategory' ? 'subcategory' : 'category'];
        const monthly = (records) => months.map((month) => total(records.filter((t) => GROUPS.month(t) === month)));
        return {
          result_id: context.keep({ ...totals, groups: byMonth }),
          months,
          all: monthly(list),
          average_a_month: round(totals.expenses / months.length),
          trends: groups.slice(0, 20).map((g) => ({
            name: g.name,
            amounts: monthly(list.filter((t) => nameOf(t) === g.name)),
            average_a_month: round(g.expenses / months.length),
          })),
          ...(toDay(args.end_date, 'end_date') > now() && { note: 'The last month is not over yet' }),
          ...hint,
        };
      },
    },
    {
      label: 'Looking for repeated spending',
      about: periodOf,
      found: (r) => `${r.count} found`,
      declaration: {
        name: 'repeated_expenses',
        description: 'What is bought again and again: how often, the days between, the usual amount, the last time, and whether the price went up. Use it for how long something lasts, what is paid every month, and habits. Give a period of several months.',
        parameters: {
          type: 'object',
          properties: {
            ...period,
            ...withoutType,
            same_by: { type: 'string', enum: ['subcategory', 'note'], description: 'What makes two records the same thing. subcategory if left out' },
            min_times: { type: 'integer', description: '3 if left out' },
          },
          required: ['start_date', 'end_date'],
        },
      },
      run: async (args) => {
        const { list, hint } = await load({ ...args, type: 'expense' });
        const byNote = args.same_by === 'note';
        const things = new Map();
        list.filter((t) => !byNote || toText(t.description, 60)).forEach((t) => {
          const name = GROUPS[byNote ? 'note' : 'subcategory'](t);
          things.set(name, [...(things.get(name) || []), t]);
        });
        const least = Math.max(2, Math.floor(Number(args.min_times)) || 3);
        const found = [...things].filter(([, records]) => records.length >= least).map(([name, records]) => {
          const sorted = [...records].sort((a, b) => new Date(a.date) - new Date(b.date));
          const [first, last] = [sorted[0], sorted[sorted.length - 1]];
          const days = differenceInCalendarDays(new Date(last.date), new Date(first.date));
          return {
            name,
            times: sorted.length,
            total: total(sorted),
            average_amount: round(total(sorted) / sorted.length),
            average_days_between: Math.round((days / (sorted.length - 1)) * 10) / 10,
            first: { date: GROUPS.day(first), amount: amountOf(first) },
            last: { date: GROUPS.day(last), amount: amountOf(last), days_ago: differenceInCalendarDays(now(), new Date(last.date)) },
          };
        }).sort((a, b) => b.total - a.total);
        return { count: found.length, repeated: found.slice(0, 25), ...hint };
      },
    },
    {
      label: 'Looking for unusual spending',
      about: periodOf,
      found: (r) => `${r.count} found`,
      declaration: {
        name: 'unusual_expenses',
        description: 'Expenses of a period that are much larger than usual for the same subcategory. Usual is the middle amount in the months before.',
        parameters: {
          type: 'object',
          properties: {
            ...period,
            ...withoutType,
            times_larger: { type: 'number', description: 'How many times the usual amount counts as unusual. 2 if left out' },
            months_before: { type: 'integer', description: 'How many earlier months show what is usual, 1 to 24. 6 if left out' },
          },
          required: ['start_date', 'end_date'],
        },
      },
      run: async (args, context) => {
        const months = Math.min(24, Math.max(1, Math.floor(Number(args.months_before)) || 6));
        const start = toDay(args.start_date, 'start_date');
        const { min_amount: least, max_amount: most, ...rest } = args;
        const [current, past] = await Promise.all([
          load({ ...args, type: 'expense' }),
          // The amounts limit what is reported, not what is usual.
          load({ ...rest, type: 'expense', start_date: format(subMonths(start, months), 'yyyy-MM-dd'), end_date: format(subDays(start, 1), 'yyyy-MM-dd') }),
        ]);
        const usual = new Map();
        past.list.forEach((t) => usual.set(GROUPS.subcategory(t), [...(usual.get(GROUPS.subcategory(t)) || []), amountOf(t)]));
        const middle = (amounts) => {
          const sorted = [...amounts].sort((a, b) => a - b);
          const half = Math.floor(sorted.length / 2);
          return sorted.length % 2 ? sorted[half] : round((sorted[half - 1] + sorted[half]) / 2);
        };
        const factor = Math.max(1.1, Number(args.times_larger) || 2);
        const found = [];
        const unknown = [];
        current.list.forEach((t) => {
          const amounts = usual.get(GROUPS.subcategory(t)) || [];
          // Fewer than 3 records do not show what is usual.
          if (amounts.length < 3) unknown.push(t);
          else if (amountOf(t) >= middle(amounts) * factor) found.push({ record: t, usual: middle(amounts) });
        });
        found.sort((a, b) => (amountOf(b.record) - b.usual) - (amountOf(a.record) - a.usual));
        unknown.sort((a, b) => amountOf(b) - amountOf(a));
        return {
          result_id: context.keep({ count: found.length, records: found.map(({ record }) => shown(record)) }),
          count: found.length,
          unusual: found.slice(0, 15).map(({ record, usual: amount }) => ({ ...forModel(record), usual_amount: amount })),
          without_enough_earlier_records: unknown.slice(0, 5).map(forModel),
          ...current.hint,
        };
      },
    },
    {
      label: 'Looking through your records',
      about: periodOf,
      found: (r) => entries(r.found, r.total_of_all_found.expenses, r.total_of_all_found.income),
      declaration: {
        name: 'find_transactions',
        description: 'Single records with their id. Use it for what, when, the largest or latest ones, and to find the id of a record before changing it.',
        parameters: {
          type: 'object',
          properties: {
            ...period,
            ...filters,
            doubles_only: { type: 'boolean', description: 'Only records that may have been entered twice: same day, amount and category' },
            sort: { type: 'string', enum: ['newest', 'oldest', 'largest', 'smallest'] },
            limit: { type: 'integer', description: 'How many to read yourself, 1 to 25. 10 if left out. show_records can show the person more' },
          },
          required: ['start_date', 'end_date'],
        },
      },
      run: async (args, context) => {
        const orders = {
          newest: (a, b) => new Date(b.date) - new Date(a.date),
          oldest: (a, b) => new Date(a.date) - new Date(b.date),
          largest: (a, b) => amountOf(b) - amountOf(a),
          smallest: (a, b) => amountOf(a) - amountOf(b),
        };
        const found = await load(args);
        const alike = (t) => [format(new Date(t.date), 'yyyy-MM-dd'), isIncome(t), amountOf(t), t.category, t.subCategory].join('|').toLowerCase();
        const times = {};
        found.list.forEach((t) => { times[alike(t)] = (times[alike(t)] || 0) + 1; });
        const list = found.list
          .filter((t) => !args.doubles_only || times[alike(t)] > 1)
          .sort(orders[args.sort] || orders.newest);
        const limit = Math.min(25, Math.max(1, Math.floor(Number(args.limit)) || 10));
        return {
          result_id: context.keep({ count: list.length, records: list.map(shown) }),
          found: list.length,
          ...found.hint,
          // They may have written it down as a note instead.
          ...(args.text && found.notes.length && { day_notes_with_these_words: `${found.notes.length}, see find_notes` }),
          total_of_all_found: { expenses: total(list.filter((t) => !isIncome(t))), income: total(list.filter(isIncome)) },
          records: list.slice(0, limit).map(forModel),
        };
      },
    },
    {
      label: 'Reading your notes',
      about: (args) => [daysOf(args), args.text && `"${toText(args.text, 40)}"`].filter(Boolean).join(', '),
      found: (r) => `${r.found} ${r.found === 1 ? 'note' : 'notes'}`,
      declaration: {
        name: 'find_notes',
        description: 'The day notes: text without an amount that the person wrote down on a day, like a diary, such as an investment, a detail to remember or what happened. Not the note of an expense, which find_transactions searches. Use it for what they wrote, and to find the id of a day note before changing it.',
        parameters: {
          type: 'object',
          properties: { ...period, text: filters.text, limit: { type: 'integer', description: 'How many to read yourself, newest first, 1 to 25. 10 if left out' } },
          required: ['start_date', 'end_date'],
        },
      },
      run: async ({ start_date, end_date, text, limit }, context) => {
        const { notes } = await load({ start_date, end_date, text });
        const list = notes.sort((a, b) => new Date(b.date) - new Date(a.date));
        return {
          result_id: context.keep({ count: list.length, records: list.map((t) => ({ date: GROUPS.day(t), name: 'Note', is_note: true, note: toText(t.description, 1000) })) }),
          found: list.length,
          notes: list.slice(0, Math.min(25, Math.max(1, Math.floor(Number(limit)) || 10)))
            .map((t) => ({ id: t.id, date: GROUPS.day(t), text: toText(t.description, MAX_NOTE) })),
        };
      },
    },
    {
      label: 'Working it out',
      about: ({ sums }) => (sums || []).join(', '),
      found: ({ results }) => results.map((r) => r.result ?? '').join(', '),
      declaration: {
        name: 'calculate',
        description: 'Exact arithmetic. Use it for every number that no other tool gives: averages, shares, splitting a bill, plans, what is left over.',
        parameters: {
          type: 'object',
          properties: { sums: { type: 'array', items: { type: 'string' }, description: 'Up to 10, only numbers and + - * / ^ ( ) %, such as (45000-31250)/12 or 1200*18%' } },
          required: ['sums'],
        },
      },
      run: async ({ sums }) => {
        if (!Array.isArray(sums) || !sums.length) throw new Error('sums must be a list, such as ["1200*18%"]');
        return {
          results: sums.slice(0, 10).map((sum) => {
            try {
              return { sum, result: calculate(sum) };
            } catch (error) {
              return { sum, error: error.message };
            }
          }),
        };
      },
    },
    {
      label: 'Checking your categories',
      declaration: { name: 'list_categories', description: 'The categories of this app with the subcategories of this person.' },
      run: async () => ({
        expense: Object.fromEntries(await Promise.all(Object.keys(expenseCategories).map(async (name) => [name, await subcategoriesOf(name)]))),
        income: INCOME_CATEGORIES,
      }),
    },
    {
      label: 'Preparing the record',
      declaration: {
        name: 'add_transaction',
        description: 'Adds one expense or income. The app asks the person to confirm it. Call it once per record.',
        parameters: {
          type: 'object',
          properties: NEW_RECORD,
          required: ['type', 'amount', 'category'],
        },
      },
      prepare: async (args) => {
        const { record, done, save } = await prepareNew(args);
        return { done, save: async () => { await save(); onChange(); }, title: isIncome(record) ? 'Add this income?' : 'Add this expense?', lines: describe(record), fields: editable(record) };
      },
    },
    {
      label: 'Preparing the records',
      declaration: {
        name: 'add_transactions',
        description: `Adds 2 to ${MAX_AT_ONCE} expenses or incomes with one question to the person. Use it when they name several things at once, such as "milk 50, eggs 70 and petrol 500".`,
        parameters: {
          type: 'object',
          properties: { records: { type: 'array', items: { type: 'object', properties: NEW_RECORD, required: ['type', 'amount', 'category'] } } },
          required: ['records'],
        },
      },
      prepare: async ({ records }) => {
        const changes = await each(records, prepareNew);
        const sums = [['Total spent', changes.filter((c) => !isIncome(c.record))], ['Total income', changes.filter((c) => isIncome(c.record))]];
        return {
          title: `Add these ${changes.length} records?`,
          lines: [
            ...changes.map(({ record }, i) => ({ label: `${i + 1}. ${shortDay(record)}`, value: `${rupees(record.amount)} ${GROUPS.subcategory(record)}${isIncome(record) ? ', income' : ''}${record.description ? ` (${record.description})` : ''}` })),
            ...sums.filter(([, list]) => list.length).map(([label, list]) => ({ label, value: rupees(total(list.map((c) => c.record))) })),
          ],
          fields: editableList(changes),
          done: changes.map((c) => c.done).join('; '),
          save: () => saveAll(changes).finally(onChange),
        };
      },
    },
    {
      label: 'Preparing the change',
      declaration: {
        name: 'change_transaction',
        description: 'Changes one record. Get its id and date from find_transactions first. Give only the fields that change. The app asks the person to confirm it.',
        parameters: {
          type: 'object',
          properties: {
            ...ONE_RECORD,
            ...CHANGES,
          },
          required: ['id', 'current_date'],
        },
      },
      prepare: async (args) => {
        const { before, record, done, save } = await prepareChange(args);
        const lines = changedLines({ before, record });
        if (!lines.some((line) => line.was)) throw new Error('Nothing would change');
        return { title: 'Change this record?', lines, fields: editable(record), done, save: async () => { await save(); onChange(); } };
      },
    },
    {
      label: 'Preparing the changes',
      declaration: {
        name: 'change_transactions',
        description: `Changes 2 to ${MAX_AT_ONCE} records with one question to the person, such as moving them to another category. Get their ids and dates from find_transactions first.`,
        parameters: {
          type: 'object',
          properties: {
            records: {
              type: 'array',
              items: { type: 'object', properties: { ...ONE_RECORD, ...CHANGES }, required: ['id', 'current_date'] },
              description: 'With each record, only what changes in that one alone',
            },
            for_all: { type: 'object', properties: CHANGES, description: 'What changes in all of them' },
          },
          required: ['records'],
        },
      },
      prepare: async ({ records, for_all: forAll }) => {
        const all = await each(records, (record) => prepareChange({ ...forAll, ...record }));
        if (new Set(all.map((c) => c.id)).size < all.length) throw new Error('A record is in the list twice');
        const changes = all.map((c, i) => ({ ...c, number: i + 1, lines: changedLines(c) })).filter((c) => c.lines.some((line) => line.was));
        if (!changes.length) throw new Error('Nothing would change');
        const join = (lines, field) => lines.filter((line) => line.was).map((line) => line[field]).join(', ');
        return {
          title: changes.length === 1 ? 'Change this record?' : `Change these ${changes.length} records?`,
          lines: changes.map(({ before, lines, number }) => ({
            label: `${number}. ${shortDay(before)}, ${rupees(amountOf(before))} ${toText(before.description, 40) || GROUPS.subcategory(before)}`,
            was: join(lines, 'was'),
            value: join(lines, 'value'),
          })),
          fields: editableList(all),
          done: changes.map((c) => c.done).join('; '),
          save: () => saveAll(changes).finally(onChange),
        };
      },
    },
    {
      label: 'Preparing the note',
      declaration: {
        name: 'add_note',
        description: 'Writes a day note: only text on a day, without an amount in the totals. Use it when they want something noted or remembered, or a diary entry. Money that they spent or received is add_transaction. The app asks the person to confirm it.',
        parameters: {
          type: 'object',
          properties: { text: { type: 'string', description: 'In their own words and language' }, date: NEW_RECORD.date },
          required: ['text'],
        },
      },
      prepare: async (args) => {
        const record = { type: 'note', description: noteText(args.text), date: dateFor(args.date) };
        return {
          title: 'Add this note?',
          lines: noteLines(record),
          fields: noteFields(record),
          done: `the note "${toText(record.description, 60)}"`,
          save: async () => { await write(addTransactionToDB(uid, record)); onChange(); },
        };
      },
    },
    {
      label: 'Preparing the change',
      declaration: {
        name: 'change_note',
        description: 'Changes the text or the day of one day note. Get its id and date from find_notes first. The app asks the person to confirm it.',
        parameters: {
          type: 'object',
          properties: {
            id: ONE_RECORD.id,
            current_date: { type: 'string', description: 'The date the note has now, from find_notes' },
            text: { type: 'string', description: 'The whole new text, with what stays the same' },
            date: CHANGES.date,
          },
          required: ['id', 'current_date'],
        },
      },
      prepare: async (args) => {
        const month = getMonthYearPath(toDay(args.current_date, 'current_date'));
        const records = (await read(fetchTransactionsForMonth(uid, month))) || {};
        const before = Object.hasOwn(records, args.id || '') && records[args.id];
        if (!before || !isNote(before)) throw new Error('There is no such note. Look it up with find_notes');
        const record = { ...before };
        if (args.text != null) {
          // find_notes gave only its beginning, so a new text would lose the rest.
          if (String(before.description || '').length > MAX_NOTE) throw new Error('This note is too long to change here. The person can edit it on Home');
          record.description = noteText(args.text);
        }
        if (args.date && args.date !== GROUPS.day(before)) record.date = dateFor(args.date);
        const old = noteLines(before);
        const lines = noteLines(record).map((line, i) => (line.value === old[i].value ? line : { ...line, was: old[i].value }));
        if (!lines.some((line) => line.was)) throw new Error('Nothing would change');
        return {
          title: 'Change this note?',
          lines,
          fields: noteFields(record),
          done: `the change to the note "${toText(record.description, 60)}"`,
          save: async () => { await write(updateTransactionInDB(uid, args.id, record, month)); onChange(); },
        };
      },
    },
    ...overallNoteTools({ uid, noteText, maxNote: MAX_NOTE }),
    {
      label: 'Preparing the subcategory',
      declaration: {
        name: 'add_subcategory',
        description: 'Adds a subcategory to an expense category, only when the person wants a new one. The app asks the person to confirm it. After the first one, each new record of that category needs a subcategory.',
        parameters: {
          type: 'object',
          properties: { category: { type: 'string' }, name: { type: 'string' } },
          required: ['category', 'name'],
        },
      },
      prepare: async (args) => {
        const category = toExpenseCategory(args.category);
        const name = toText(args.name, 50);
        if (!name) throw new Error('name is missing');
        if ((await subcategoriesOf(category)).some((sub) => same(sub, name))) throw new Error(`${category} already has ${name}`);
        return {
          title: 'Add this subcategory?',
          lines: [{ label: 'Category', value: category }, { label: 'New subcategory', value: name }],
          fields: [
            { name: 'category', label: 'Category', kind: 'choice', value: category, options: Object.keys(expenseCategories) },
            { name: 'name', label: 'New subcategory', kind: 'text', value: name, max: 50 },
          ],
          done: `subcategory "${name}" in ${category}`,
          save: async () => {
            await write(saveCustomSubcategory(uid, category, name));
            syncWidgets(uid); // the phone widget offers it too
          },
        };
      },
    },
    {
      label: 'Preparing the new name',
      declaration: {
        name: 'rename_subcategory',
        description: 'Renames a subcategory that the person added. Records keep the old name: to bring them along, use change_transactions afterwards. The app asks the person to confirm it.',
        parameters: {
          type: 'object',
          properties: { category: { type: 'string' }, name: { type: 'string', description: 'The name now' }, new_name: { type: 'string' } },
          required: ['category', 'name', 'new_name'],
        },
      },
      prepare: async (args) => {
        const category = toExpenseCategory(args.category);
        const own = await read(getCustomSubcategories(uid, category));
        const old = own.find((sub) => same(sub.name, args.name));
        if (!old) throw new Error(`Only these can be renamed in ${category}: ${own.map((sub) => sub.name).join(', ') || 'none'}`);
        const name = toText(args.new_name, 50);
        if (!name) throw new Error('new_name is missing');
        if (name === old.name) throw new Error('Nothing would change');
        if (!same(name, old.name) && (await subcategoriesOf(category)).some((sub) => same(sub, name))) throw new Error(`${category} already has ${name}`);
        return {
          title: 'Rename this subcategory?',
          lines: [{ label: 'Category', value: category }, { label: 'Subcategory', value: name, was: old.name }],
          fields: [{ name: 'new_name', label: 'New name', kind: 'text', value: name, max: 50 }],
          done: `the new name "${name}" in ${category}`,
          save: async () => {
            await write(renameCustomSubcategory(uid, category, old, name));
            syncWidgets(uid);
          },
        };
      },
    },
  ];
}
