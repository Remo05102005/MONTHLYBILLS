// The ways to show an answer, besides text. The model says what to show, but it never supplies a number:
// every figure comes from a result that a reading tool has kept in the app. So a chart cannot be made up.

const MAX_RECORDS = 50;
const VALUES = ['expenses', 'income', 'income_minus_expenses', 'count'];

const words = (value, max) => String(value ?? '').trim().slice(0, max);
const resultId = { type: 'string', description: 'result_id from a tool that reads records' };

const groupsOf = (context, id) => {
  const { groups } = context.result(id);
  if (!groups) throw new Error(`${id} has no groups. Call summarize_transactions with group_by first`);
  return groups;
};

const outputTools = [
  {
    label: 'Preparing the numbers',
    declaration: {
      name: 'show_numbers',
      description: 'Shows 1 to 4 large numbers. Good for one total, or for two periods side by side.',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: { label: { type: 'string', description: 'Short, such as "Spent in June"' }, result_id: resultId, value: { type: 'string', enum: VALUES } },
              required: ['label', 'result_id', 'value'],
            },
          },
        },
        required: ['items'],
      },
    },
    show: (args, context) => {
      const items = (args.items || []).slice(0, 4).map((item) => {
        const value = VALUES.includes(item.value) ? context.result(item.result_id)[item.value] : undefined;
        if (typeof value !== 'number') throw new Error(`${item.result_id} has no value ${item.value}. Use a result of summarize_transactions`);
        return { label: words(item.label, 40), value, money: item.value !== 'count' };
      });
      if (!items.length) throw new Error('items is empty');
      return { kind: 'numbers', items };
    },
  },
  {
    label: 'Drawing the chart',
    declaration: {
      name: 'show_chart',
      description: 'Shows the groups of one result as bars: by category, month, week, day or weekday. With compare_result_id it puts a second period, grouped the same way, beside it.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          result_id: resultId,
          value: { type: 'string', enum: ['expenses', 'income', 'both'], description: 'expenses if left out. both only without a comparison' },
          label: { type: 'string', description: 'Name of the period, needed with compare_result_id' },
          compare_result_id: resultId,
          compare_label: { type: 'string' },
        },
        required: ['title', 'result_id'],
      },
    },
    show: (args, context) => {
      const groups = groupsOf(context, args.result_id);
      const title = words(args.title, 80);
      const field = args.value === 'income' ? 'income' : 'expenses';
      let series;
      let rows;
      if (args.compare_result_id) {
        const others = groupsOf(context, args.compare_result_id);
        const names = [...new Set([...groups, ...others].map((g) => g.name))];
        const valueIn = (list, name) => list.find((g) => g.name === name)?.[field] || 0;
        series = [words(args.label, 30) || 'First', words(args.compare_label, 30) || 'Second'];
        rows = names.map((name) => ({ name, values: [valueIn(groups, name), valueIn(others, name)] }));
      } else if (args.value === 'both') {
        series = ['Expenses', 'Income'];
        rows = groups.map((g) => ({ name: g.name, values: [g.expenses, g.income] }));
      } else {
        series = [field === 'income' ? 'Income' : 'Expenses'];
        rows = groups.map((g) => ({ name: g.name, values: [g[field]] }));
      }
      rows = rows.filter((row) => row.values.some((v) => v > 0));
      if (!rows.length) throw new Error('There is nothing to draw: all values are 0');
      return { kind: 'chart', title, series, rows: rows.slice(0, 31), ...(rows.length > 31 && { more: rows.length - 31 }) };
    },
  },
  {
    label: 'Preparing the list',
    declaration: {
      name: 'show_records',
      description: 'Shows the records of a find_transactions, find_notes or find_overall_notes result as a list. The person sees up to 50, also those you did not read.',
      parameters: { type: 'object', properties: { title: { type: 'string' }, result_id: resultId }, required: ['title', 'result_id'] },
    },
    show: (args, context) => {
      const { records } = context.result(args.result_id);
      if (!records) throw new Error(`${args.result_id} is not a result of find_transactions, find_notes or find_overall_notes`);
      if (!records.length) throw new Error('This result is empty');
      return {
        kind: 'records',
        title: words(args.title, 80),
        records: records.slice(0, MAX_RECORDS),
        ...(records.length > MAX_RECORDS && { more: records.length - MAX_RECORDS }),
      };
    },
  },
  {
    label: 'Finishing',
    declaration: {
      name: 'suggest_next',
      description: 'Offers 1 to 3 short follow-up questions as buttons, in the words the person would use. Only when a next step is really useful.',
      parameters: { type: 'object', properties: { questions: { type: 'array', items: { type: 'string' } } }, required: ['questions'] },
    },
    show: (args) => {
      const questions = (args.questions || []).map((q) => words(q, 60)).filter(Boolean).slice(0, 3);
      if (!questions.length) throw new Error('questions is empty');
      return { kind: 'next', questions };
    },
  },
];

export default outputTools;
