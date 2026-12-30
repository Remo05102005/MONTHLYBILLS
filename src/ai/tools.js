import { endOfDay, format, getDay, startOfDay, startOfWeek } from 'date-fns';
import { expenseCategories } from '../constants/categories';
import { getData, addData } from '../firebase/database';
import { getCustomSubcategories } from '../firebase/customSubcategories';
import { addTransactionToDB, fetchTransactionsByDateRange, fetchTransactionsForMonth, updateTransactionInDB } from '../firebase/transactions';
import { withTimeLimit } from '../firebase/widget';
import { getMonthYearPath } from '../utils/transactionPathUtils';

// What the assistant can do. Each tool has a description for the model, which picks by itself.
//   run(args, context)  reads, and may run freely
//   about(args), found(result)  a few words for the person on what is read and what came out
//   prepare(args)       checks a change and returns { title, lines, done, save, fields }; the app saves it only after a yes
//                       fields can be edited on the card. The edits come back to prepare as args, so they are checked too
// There is no tool that deletes, on purpose.
// The model sees totals and a few records, never all of them. What was found stays in the app under a result_id,
// and the tools in outputs.js show it from there.

const INCOME_CATEGORIES = ['Salary', 'Others'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MAX_AMOUNT = 100000000;

const amountOf = (t) => Number(t.amount) || 0;
const round = (n) => Math.round(n * 100) / 100;
const total = (list) => round(list.reduce((sum, t) => sum + amountOf(t), 0));
const isIncome = (t) => t.type === 'income';
const rupees = (n) => `₹${n.toLocaleString('en-IN')}`;
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const read = (work) => withTimeLimit(work).catch(() => { throw new Error('The records could not be loaded. The internet may be off.'); });
// Offline, Firebase keeps a change and sends it later, so "no answer" must not be told as "not saved".
const write = (work) => withTimeLimit(work).catch((error) => {
  const uncertain = /in time/.test(error.message);
  throw Object.assign(new Error(uncertain
    ? 'No answer from the database. It may still be saved later. Do not try again: ask the person to check the list first.'
    : 'It was not saved.'), { uncertain });
});

const toDay = (value, name) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  const day = match && new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (!day || day.getDate() !== Number(match[3]) || day.getFullYear() < 2000 || day.getFullYear() > 2100) {
    throw new Error(`${name} must be a real date written as YYYY-MM-DD`);
  }
  return day;
};

const toAmount = (value) => {
  const amount = round(Number(String(value ?? '').replace(/[₹,\s]/g, '')));
  if (!(amount > 0) || amount > MAX_AMOUNT) throw new Error('amount must be a number above 0');
  return amount;
};

const toText = (value, max) => String(value ?? '').trim().slice(0, max);

const GROUPS = {
  category: (t) => t.category || 'Others',
  subcategory: (t) => (t.subCategory ? `${t.category} - ${t.subCategory}` : t.category || 'Others'),
  month: (t) => format(new Date(t.date), 'yyyy-MM'),
  week: (t) => `week of ${format(startOfWeek(new Date(t.date), { weekStartsOn: 1 }), 'yyyy-MM-dd')}`,
  day: (t) => format(new Date(t.date), 'yyyy-MM-dd'),
  weekday: (t) => WEEKDAYS[getDay(new Date(t.date))],
};

const period = {
  start_date: { type: 'string', description: 'First day, YYYY-MM-DD' },
  end_date: { type: 'string', description: 'Last day, included, YYYY-MM-DD' },
};
const filters = {
  type: { type: 'string', enum: ['expense', 'income'], description: 'Leave out for both' },
  category: { type: 'string', description: 'Exact category name' },
  subcategory: { type: 'string', description: 'Exact subcategory name' },
  text: { type: 'string', description: 'Words to look for in the note, category or subcategory' },
};

const describe = (t) => [
  { label: 'Type', value: isIncome(t) ? 'Income' : 'Expense' },
  { label: 'Amount', value: rupees(t.amount) },
  { label: 'Category', value: t.subCategory ? `${t.category} - ${t.subCategory}` : t.category },
  { label: 'Date', value: format(new Date(t.date), 'd MMM yyyy') },
  ...(t.description ? [{ label: 'Note', value: t.description }] : []),
];

// What the person sees of a reading step while the assistant works.
const dayText = (value, name) => format(toDay(value, name), 'd MMM yyyy');
const periodOf = (args) => [
  args.start_date === args.end_date ? dayText(args.start_date, 'start_date') : `${dayText(args.start_date, 'start_date')} to ${dayText(args.end_date, 'end_date')}`,
  toText(args.subcategory || args.category, 40),
  args.text && `"${toText(args.text, 40)}"`,
].filter(Boolean).join(', ');
const entries = (count, spent, earned) => [
  count === 1 ? '1 entry' : `${count.toLocaleString('en-IN')} entries`,
  spent > 0 && `${rupees(spent)} spent`,
  earned > 0 && `${rupees(earned)} income`,
].filter(Boolean).join(', ');

// One record as show_records shows it.
const shown = (t) => ({
  date: format(new Date(t.date), 'yyyy-MM-dd'),
  name: t.subCategory ? `${t.category} - ${t.subCategory}` : t.category || 'Others',
  amount: amountOf(t),
  income: isIncome(t),
  note: toText(t.description, 200),
});

export default function makeTools({ uid, onChange = () => {}, now = () => new Date() }) {
  const load = async (args) => {
    const start = startOfDay(toDay(args.start_date, 'start_date'));
    const end = endOfDay(toDay(args.end_date, 'end_date'));
    if (start > end) throw new Error('start_date must not be after end_date');
    if (end - start > 6 * 366 * 86400000) throw new Error('Ask for at most 6 years at once');
    const records = await read(fetchTransactionsByDateRange(uid, start, end));
    return Object.entries(records || {})
      .map(([id, t]) => ({ ...t, id }))
      .filter((t) => {
        const day = new Date(t.date);
        const words = `${t.description || ''} ${t.category || ''} ${t.subCategory || ''}`.toLowerCase();
        return day >= start && day <= end
          && (!args.type || (args.type === 'income') === isIncome(t))
          && (!args.category || same(t.category, args.category))
          && (!args.subcategory || same(t.subCategory, args.subcategory))
          && (!args.text || words.includes(String(args.text).trim().toLowerCase()));
      });
  };

  const subcategoriesOf = async (category) => {
    const custom = await read(getCustomSubcategories(uid, category));
    return [...new Set([...(expenseCategories[category] || []), ...custom.map((s) => s.name)])];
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
      throw new Error(subs.length ? `subcategory for ${category} must be one of: ${subs.join(', ')}` : `${category} has no subcategories. Put it in the note instead`);
    }
    return { category };
  };

  // What the person can correct on the card. The names are the parameters of the tool.
  const editable = (record) => [
    { name: 'amount', label: 'Amount (₹)', kind: 'amount', value: String(record.amount) },
    { name: 'category', label: 'Category', kind: 'choice', value: record.category || '', options: isIncome(record) ? INCOME_CATEGORIES : Object.keys(expenseCategories) },
    { name: 'subcategory', label: 'Subcategory', kind: 'choice', value: record.subCategory || '', dependsOn: 'category', options: subcategoriesOf, freeFor: 'Others' },
    { name: 'note', label: 'Note', kind: 'text', value: record.description || '' },
    { name: 'date', label: 'Date', kind: 'date', value: format(new Date(record.date), 'yyyy-MM-dd') },
  ];

  // That day, at the present time of day, as in the add form.
  const dateFor = (value) => {
    const moment = now();
    if (!value) return moment.toISOString();
    const day = toDay(value, 'date');
    day.setHours(moment.getHours(), moment.getMinutes(), moment.getSeconds());
    return day.toISOString();
  };

  return [
    {
      label: 'Adding up your records',
      about: periodOf,
      found: (r) => entries(r.count, r.expenses, r.income),
      declaration: {
        name: 'summarize_transactions',
        description: 'Totals of expenses and income in a period, with optional groups. Use it for how much, comparisons, trends and savings. Call it once per period to compare periods.',
        parameters: {
          type: 'object',
          properties: { ...period, ...filters, group_by: { type: 'string', enum: Object.keys(GROUPS) } },
          required: ['start_date', 'end_date'],
        },
      },
      run: async (args, context) => {
        const list = await load(args);
        const income = total(list.filter(isIncome));
        const expenses = total(list.filter((t) => !isIncome(t)));
        const result = { expenses, income, income_minus_expenses: round(income - expenses), count: list.length };
        const nameOf = GROUPS[args.group_by];
        if (!nameOf) return { result_id: context.keep({ ...result }), ...result };
        const groups = {};
        list.forEach((t) => {
          const name = nameOf(t);
          groups[name] = groups[name] || { name, expenses: 0, income: 0, count: 0 };
          groups[name][isIncome(t) ? 'income' : 'expenses'] += amountOf(t);
          groups[name].count += 1;
        });
        const byTime = ['month', 'week', 'day'].includes(args.group_by);
        const sorted = Object.values(groups)
          .map((g) => ({ ...g, expenses: round(g.expenses), income: round(g.income) }))
          .sort((a, b) => (byTime ? a.name.localeCompare(b.name) : b.expenses + b.income - a.expenses - a.income));
        return {
          result_id: context.keep({ ...result, groups: sorted }),
          ...result,
          groups: sorted.slice(0, 40),
          ...(sorted.length > 40 && { groups_left_out: sorted.length - 40 }),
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
            min_amount: { type: 'number' },
            max_amount: { type: 'number' },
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
        const list = (await load(args))
          .filter((t) => (args.min_amount == null || amountOf(t) >= args.min_amount) && (args.max_amount == null || amountOf(t) <= args.max_amount))
          .sort(orders[args.sort] || orders.newest);
        const limit = Math.min(25, Math.max(1, Math.floor(Number(args.limit)) || 10));
        return {
          result_id: context.keep({ count: list.length, records: list.map(shown) }),
          found: list.length,
          total_of_all_found: { expenses: total(list.filter((t) => !isIncome(t))), income: total(list.filter(isIncome)) },
          records: list.slice(0, limit).map((t) => ({
            id: t.id,
            date: format(new Date(t.date), 'yyyy-MM-dd'),
            type: isIncome(t) ? 'income' : 'expense',
            amount: amountOf(t),
            category: t.category,
            subcategory: t.subCategory,
            note: toText(t.description, 200) || undefined,
          })),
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
      label: 'Checking your to-dos',
      found: (r) => `${r.count} found`,
      declaration: {
        name: 'list_todos',
        description: 'The to-do list of this person.',
        parameters: { type: 'object', properties: { status: { type: 'string', enum: ['open', 'done', 'all'], description: 'open if left out' } } },
      },
      run: async ({ status = 'open' }) => {
        const todos = Object.values((await read(getData(`users/${uid}/todos`))) || {})
          .filter((t) => status === 'all' || Boolean(t.completed) === (status === 'done'));
        return {
          count: todos.length,
          todos: todos.slice(0, 50).map((t) => ({
            title: toText(t.title, 200),
            details: toText(t.description, 200) || undefined,
            done: Boolean(t.completed),
            due: t.dueDate && !isNaN(new Date(t.dueDate)) ? format(new Date(t.dueDate), 'yyyy-MM-dd') : undefined,
          })),
        };
      },
    },
    {
      label: 'Checking your weight',
      about: periodOf,
      found: (r) => (r.count === 1 ? '1 entry' : `${r.count} entries`),
      declaration: {
        name: 'weight_history',
        description: 'Body weight entries in kg in a period, and the target weight.',
        parameters: { type: 'object', properties: period, required: ['start_date', 'end_date'] },
      },
      run: async (args) => {
        toDay(args.start_date, 'start_date');
        toDay(args.end_date, 'end_date');
        const [weights, target] = await read(Promise.all([getData(`users/${uid}/weights`), getData(`users/${uid}/settings/targetWeight`)]));
        const list = Object.values(weights || {})
          .filter((w) => w.date && !isNaN(new Date(w.date)))
          .map((w) => ({ date: format(new Date(w.date), 'yyyy-MM-dd'), kg: Number(w.weight) }))
          .filter((w) => w.date >= args.start_date && w.date <= args.end_date)
          .sort((a, b) => a.date.localeCompare(b.date));
        return { target_kg: target, count: list.length, first: list[0], last: list[list.length - 1], entries: list.slice(-60) };
      },
    },
    {
      label: 'Preparing the record',
      declaration: {
        name: 'add_transaction',
        description: 'Adds one expense or income. The app asks the person to confirm it. Call it once per record.',
        parameters: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['expense', 'income'] },
            amount: { type: 'number', description: 'Rupees' },
            category: { type: 'string', description: `For an expense: ${Object.keys(expenseCategories).join(', ')}. For income: ${INCOME_CATEGORIES.join(', ')}` },
            subcategory: { type: 'string', description: 'Needed for Petrol, Bills and Others. For Others, a few words on what it was' },
            note: { type: 'string' },
            date: { type: 'string', description: 'YYYY-MM-DD. Today if left out' },
          },
          required: ['type', 'amount', 'category'],
        },
      },
      prepare: async (args) => {
        const type = args.type === 'income' ? 'income' : 'expense';
        const record = {
          type,
          ...(await checkCategory(type, args.category, args.subcategory)),
          amount: toAmount(args.amount),
          ...(toText(args.note, 200) && { description: toText(args.note, 200) }),
          date: dateFor(args.date),
        };
        return {
          title: type === 'income' ? 'Add this income?' : 'Add this expense?',
          lines: describe(record),
          fields: editable(record),
          done: `${rupees(record.amount)} ${record.subCategory || record.category}`,
          save: async () => { await write(addTransactionToDB(uid, record)); onChange(); },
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
            id: { type: 'string' },
            current_date: { type: 'string', description: 'The date the record has now, from find_transactions' },
            amount: { type: 'number' },
            category: { type: 'string' },
            subcategory: { type: 'string' },
            note: { type: 'string', description: 'The new note. Empty text removes it' },
            date: { type: 'string', description: 'The new date, YYYY-MM-DD' },
          },
          required: ['id', 'current_date'],
        },
      },
      prepare: async (args) => {
        const month = getMonthYearPath(toDay(args.current_date, 'current_date'));
        const before = ((await read(fetchTransactionsForMonth(uid, month))) || {})[args.id];
        if (!before) throw new Error('There is no such record. Look it up with find_transactions');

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

        const old = describe({ ...before, amount: amountOf(before) });
        const lines = describe(record).map((line) => {
          const was = old.find((o) => o.label === line.label)?.value;
          return was === line.value ? line : { ...line, was: was || 'empty' };
        });
        if (before.description && !record.description) lines.push({ label: 'Note', value: 'empty', was: before.description });
        if (!lines.some((line) => line.was)) throw new Error('Nothing would change');
        return {
          title: 'Change this record?',
          lines,
          fields: editable(record),
          done: `the change to ${rupees(record.amount)} ${record.subCategory || record.category}`,
          save: async () => { await write(updateTransactionInDB(uid, args.id, record, month)); onChange(); },
        };
      },
    },
    {
      label: 'Preparing the to-do',
      declaration: {
        name: 'add_todo',
        description: 'Adds one to-do. The app asks the person to confirm it.',
        parameters: {
          type: 'object',
          properties: { title: { type: 'string' }, details: { type: 'string' }, due_date: { type: 'string', description: 'YYYY-MM-DD' } },
          required: ['title'],
        },
      },
      prepare: async (args) => {
        const title = toText(args.title, 200);
        if (!title) throw new Error('title is missing');
        const due = args.due_date ? endOfDay(toDay(args.due_date, 'due_date')) : null;
        const created = now().toISOString();
        const todo = {
          title,
          description: toText(args.details, 1000),
          completed: false,
          category: 'personal',
          ...(due && { dueDate: due.toISOString() }),
          createdAt: created,
          updatedAt: created,
        };
        return {
          title: 'Add this to-do?',
          lines: [
            { label: 'To-do', value: title },
            ...(todo.description ? [{ label: 'Details', value: todo.description }] : []),
            ...(due ? [{ label: 'Due', value: format(due, 'd MMM yyyy') }] : []),
          ],
          done: `to-do "${title}"`,
          save: () => write(addData(`users/${uid}/todos`, todo)),
        };
      },
    },
  ];
}
