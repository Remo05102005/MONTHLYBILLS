import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';

// A small stand-in for Firebase: a tree in memory, and a model that follows a script.
let mockTree = {};
let mockSaveFails = null;
let mockSlow = null; // reading from the database waits for this
const mockModel = jest.fn();
const mockAt = (path) => path.split('/').reduce((node, key) => node?.[key], mockTree);
const mockPut = (path, value) => {
  const keys = path.split('/');
  const last = keys.pop();
  const node = keys.reduce((n, key) => (n[key] = n[key] || {}), mockTree);
  if (value === null) delete node[last]; else node[last] = value;
};
let mockCount = 0;
jest.mock('../firebase/config', () => ({ realtimeDb: {}, auth: { currentUser: { uid: 'u1' } } }));
jest.mock('./callModel', () => {
  class AiError extends Error { constructor(code) { super(`AI: ${code}`); this.name = 'AiError'; } }
  return { __esModule: true, AiError, default: (...args) => mockModel(...args) };
});
jest.mock('../contexts/AuthContext', () => { const user = { uid: 'u1' }; return { useAuth: () => ({ currentUser: user }) }; });
jest.mock('react-redux', () => { const dispatch = jest.fn(); return { useDispatch: () => dispatch }; });
jest.mock('../store/transactionSlice', () => ({ refreshTransactionsByMonth: jest.fn(() => 'refresh') }));
jest.mock('firebase/database', () => ({
  getDatabase: () => ({}),
  ref: (db, path) => path,
  push: (path) => { mockCount += 1; const child = `${path}/new${mockCount}`; return Object.assign(new String(child), { key: `new${mockCount}` }); }, // eslint-disable-line no-new-wrappers
  set: async (path, value) => { if (mockSaveFails) throw new Error(mockSaveFails); mockPut(String(path), value); },
  update: async (path, changes) => Object.entries(changes).forEach(([k, v]) => mockPut(`${path}/${k}`, v)),
  remove: async (path) => mockPut(String(path), null),
  orderByKey: () => (keys) => keys,
  endBefore: (key) => (keys) => keys.filter((k) => k < key),
  limitToLast: (n) => (keys) => keys.slice(-n),
  query: (path, ...rules) => ({ path, rules }),
  get: async (from) => { await mockSlow; const { path, rules } = from.rules ? from : { path: from }; let value = mockAt(String(path)) ?? null; if (rules && value) value = Object.fromEntries(rules.reduce((keys, rule) => rule(keys), Object.keys(value).sort()).map((k) => [k, value[k]])); return { val: () => value, exists: () => value !== null, forEach: (f) => Object.entries(value || {}).forEach(([key, v]) => { f({ key, val: () => v }); }) }; },
}));

const makeTools = require('./tools').default;
const runAgent = require('./agent').default;
const SubbaraoChat = require('../components/AIAssistant').default;

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).toISOString();
const now = () => new Date(2026, 5, 15, 10, 30);
const june = { start_date: '2026-06-01', end_date: '2026-06-30' };
const tools = () => makeTools({ uid: 'u1', now });
const kept = [];
const context = { keep: (r) => { kept.push(r); return `r${kept.length}`; } };
const tool = (name) => tools().find((t) => t.declaration.name === name);
const text = (t) => ({ content: { role: 'model', parts: [{ text: t }] } });
const calls = (...list) => ({ content: { role: 'model', parts: list.map(([name, args], i) => ({ functionCall: { name, args, id: `c${i}` }, ...(i === 0 && { thoughtSignature: 'sig' }) })) } });
const milk = ['add_transaction', { type: 'expense', amount: 50, category: 'milk' }];
const records = () => mockTree.users.u1.transactions;

beforeEach(() => {
  mockSaveFails = null;
  mockSlow = null;
  mockModel.mockReset();
  mockTree = { users: { u1: {
    transactions: {
      '05_2026': { m1: { type: 'expense', category: 'Milk', amount: 30, date: at(2026, 5, 31, 23) } },
      '06_2026': {
        a: { type: 'expense', category: 'Milk', amount: '100.10', date: at(2026, 6, 1, 0) },
        b: { type: 'expense', category: 'Bills', subCategory: 'Rent', amount: 9000, description: 'June rent', date: at(2026, 6, 2), widgetToken: 'secret' },
        c: { type: 'income', category: 'Salary', amount: 50000, date: at(2026, 6, 1) },
        d: { type: 'expense', category: 'Milk', amount: 50.2, date: at(2026, 6, 30, 23) },
        e: { type: 'expense', category: 'Milk', amount: 7 },
      },
    },
    customSubcategories: { Groceries: { dmart: { name: 'DMart', createdAt: 'x' } } },
  } } };
});

describe('tools', () => {
  test('none of them deletes, and every one that writes asks first', () => {
    const names = tools().map((t) => t.declaration.name);
    expect(names.some((n) => /delete|remove/.test(n))).toBe(false);
    expect(tools().filter((t) => t.prepare).map((t) => t.declaration.name)).toEqual(['add_transaction', 'change_transaction', 'add_todo']);
    expect(tools().every((t) => Boolean(t.run) !== Boolean(t.prepare))).toBe(true);
  });

  test('totals cover the first and last day, keep income apart, and skip broken dates', async () => {
    expect(await tool('summarize_transactions').run({ ...june, group_by: 'subcategory' }, context)).toEqual({
      result_id: 'r1',
      expenses: 9150.3, income: 50000, income_minus_expenses: 40849.7, count: 4,
      groups: [
        { name: 'Salary', expenses: 0, income: 50000, count: 1 },
        { name: 'Bills - Rent', expenses: 9000, income: 0, count: 1 },
        { name: 'Milk', expenses: 150.3, income: 0, count: 2 },
      ],
    });
  });

  test('records can be searched, and the widget token never leaves the app', async () => {
    const result = await tool('find_transactions').run({ ...june, text: 'RENT' }, context);
    expect(result.found).toBe(1);
    expect(result.records[0]).toMatchObject({ id: 'b', date: '2026-06-02', amount: 9000, note: 'June rent' });
    expect(JSON.stringify(result)).not.toContain('secret');
  });

  test.each([
    [{ start_date: '2026-06-31', end_date: '2026-07-01' }, /start_date/],
    [{ start_date: '2026-07-01', end_date: '2026-06-01' }, /after/],
    [{ start_date: '1999-01-01', end_date: '2026-06-01' }, /start_date/],
  ])('a wrong period is told to the model: %j', async (args, message) => {
    await expect(tool('summarize_transactions').run(args)).rejects.toThrow(message);
  });

  test.each([
    [{ type: 'expense', amount: 0, category: 'Milk' }, /amount/],
    [{ type: 'expense', amount: 'lots', category: 'Milk' }, /amount/],
    [{ type: 'expense', amount: 5, category: 'Rocket' }, /one of: Milk/],
    [{ type: 'expense', amount: 5, category: 'Bills' }, /Rent/],
    [{ type: 'expense', amount: 5, category: 'Groceries' }, /DMart/],
    [{ type: 'expense', amount: 5, category: 'Others' }, /Others needs/],
    [{ type: 'income', amount: 5, category: 'Milk' }, /Salary/],
  ])('a wrong record is refused before anyone is asked: %j', async (args, message) => {
    await expect(tool('add_transaction').prepare(args)).rejects.toThrow(message);
  });

  test('nothing is written until save, and then exactly what was shown', async () => {
    const before = JSON.stringify(mockTree);
    const change = await tool('add_transaction').prepare({ type: 'expense', amount: 120, category: 'groceries', subcategory: 'dmart', date: '2026-05-20' });
    expect(change.lines.map((l) => l.value)).toEqual(['Expense', '₹120', 'Groceries - DMart', '20 May 2026']);
    expect(JSON.stringify(mockTree)).toBe(before);
    await change.save();
    const added = Object.entries(records()['05_2026']).find(([id]) => id.startsWith('new'))[1];
    expect(added).toEqual({ type: 'expense', category: 'Groceries', subCategory: 'DMart', amount: 120, date: at(2026, 5, 20, 10).replace(':00:00', ':30:00') });
  });

  test('a change keeps the other fields and moves the record to its new month', async () => {
    const change = await tool('change_transaction').prepare({ id: 'b', current_date: '2026-06-02', amount: 9500, date: '2026-05-31' });
    expect(change.lines).toContainEqual({ label: 'Amount', value: '₹9,500', was: '₹9,000' });
    await change.save();
    expect(records()['06_2026'].b).toBeUndefined();
    expect(records()['05_2026'].b).toMatchObject({ category: 'Bills', subCategory: 'Rent', amount: 9500, description: 'June rent' });
    expect(records()['05_2026'].b.widgetToken).toBeUndefined();
    expect(Object.keys(records()['06_2026'])).toEqual(['a', 'c', 'd', 'e']);
  });

  test('a made-up id and an empty change are refused', async () => {
    await expect(tool('change_transaction').prepare({ id: 'zz', current_date: '2026-06-02', amount: 1 })).rejects.toThrow(/no such record/);
    await expect(tool('change_transaction').prepare({ id: 'b', current_date: '2026-06-02', amount: 9000 })).rejects.toThrow(/Nothing would change/);
  });
});

describe('agent', () => {
  const run = (extra = {}) => runAgent({ question: 'q', tools: tools(), callModel: mockModel, confirm: async () => true, now: now(), ...extra });

  test('runs the tools the model picks, and gives its message back unchanged', async () => {
    const picked = calls(['summarize_transactions', june], ['find_transactions', june]);
    mockModel.mockResolvedValueOnce(picked).mockResolvedValueOnce(text('You spent ₹9,150.30'));
    expect(await run()).toEqual({ text: 'You spent ₹9,150.30', blocks: [] });
    const { contents } = mockModel.mock.calls[1][0];
    expect(contents[1]).toBe(picked.content);
    expect(contents[2].parts.map((p) => [p.functionResponse.id, p.functionResponse.name])).toEqual([['c0', 'summarize_transactions'], ['c1', 'find_transactions']]);
  });

  test('without a yes nothing is saved', async () => {
    const before = JSON.stringify(mockTree);
    mockModel.mockResolvedValueOnce(calls(milk)).mockResolvedValueOnce(text('Okay'));
    await run({ confirm: async () => false });
    expect(JSON.stringify(mockTree)).toBe(before);
    expect(mockModel.mock.calls[1][0].contents[2].parts[0].functionResponse.response.status).toBe('declined');
  });

  test('a mistake of the model goes back to it, and it can correct itself', async () => {
    mockModel.mockResolvedValueOnce(calls(['fly', {}], ['summarize_transactions', {}])).mockResolvedValueOnce(text('Sorry'));
    expect((await run()).text).toBe('Sorry');
    const answers = mockModel.mock.calls[1][0].contents[2].parts.map((p) => p.functionResponse.response.error);
    expect(answers).toEqual([expect.stringMatching(/no tool/), expect.stringMatching(/start_date/)]);
  });

  test('after a save, a later failure still says that it is saved', async () => {
    mockModel.mockResolvedValueOnce(calls(milk)).mockRejectedValueOnce(new Error('offline'));
    expect((await run()).text).toBe('Saved: ₹50 Milk.');
  });

  test('a save without an answer from the database is not told as failed', async () => {
    mockSaveFails = 'No answer from the database in time';
    mockModel.mockResolvedValueOnce(calls(milk)).mockRejectedValueOnce(new Error('offline'));
    expect((await run()).text).toMatch(/No answer from the database yet for: ₹50 Milk/);
  });

  test('no record is in the question to the model before it asks, and never more than 25', async () => {
    for (let i = 0; i < 80; i += 1) records()['06_2026'][`n${i}`] = { type: 'expense', category: 'Fruits', amount: 1, description: `note-${i}`, date: at(2026, 6, 10) };
    mockModel.mockResolvedValueOnce(calls(['find_transactions', { ...june, limit: 500 }])).mockResolvedValueOnce(text('ok'));
    await run();
    const [first, second] = mockModel.mock.calls.map(([request]) => request);
    expect(JSON.stringify([first.systemInstruction, first.tools, first.contents[0]])).not.toMatch(/note-|9000|DMart/);
    expect(second.contents[2].parts[0].functionResponse.response.records).toHaveLength(25);
  });

  test('charts, numbers and lists take their figures from the app, not from the model', async () => {
    mockModel
      .mockResolvedValueOnce(calls(['summarize_transactions', { ...june, type: 'expense', group_by: 'category' }], ['summarize_transactions', { start_date: '2026-05-01', end_date: '2026-05-31', group_by: 'category' }], ['find_transactions', june]))
      .mockResolvedValueOnce(calls(
        ['show_chart', { title: 'June and May', result_id: 'r1', label: 'June', compare_result_id: 'r2', compare_label: 'May', rows: [{ name: 'Fake', values: [1] }] }],
        ['show_numbers', { items: [{ label: 'Spent', result_id: 'r1', value: 'expenses' }] }],
        ['show_records', { title: 'June', result_id: 'r3' }],
        ['suggest_next', { questions: ['And July?'] }],
        ['show_chart', { title: 'x', result_id: 'r99' }],
        ['show_records', { title: 'x', result_id: 'r1' }]
      ))
      .mockResolvedValueOnce(text('Here'));
    const { blocks } = await run();
    expect(blocks.map((b) => b.kind)).toEqual(['chart', 'numbers', 'records', 'next']);
    expect(blocks[0]).toEqual({ kind: 'chart', title: 'June and May', series: ['June', 'May'], rows: [{ name: 'Bills', values: [9000, 0] }, { name: 'Milk', values: [150.3, 30] }] });
    expect(blocks[1].items).toEqual([{ label: 'Spent', value: 9150.3, money: true }]);
    expect(blocks[2].records).toHaveLength(4);
    const errors = mockModel.mock.calls[2][0].contents[4].parts.slice(4).map((p) => p.functionResponse.response.error);
    expect(errors).toEqual([expect.stringMatching(/no result r99/), expect.stringMatching(/not a result of find/)]);
  });

  test('an answer written beside the charts is not lost', async () => {
    const both = calls(['suggest_next', { questions: ['More?'] }]);
    both.content.parts.unshift({ text: 'The answer' });
    mockModel.mockResolvedValueOnce(both).mockResolvedValueOnce({ content: null });
    expect((await run()).text).toBe('The answer');
  });

  test('a full answer beside the charts is not replaced by a closing line, and a cut one says so', async () => {
    const both = calls(['suggest_next', { questions: ['More?'] }]);
    both.content.parts.unshift({ text: 'You spent most on rent, and here is why.' });
    mockModel.mockResolvedValueOnce(both).mockResolvedValueOnce(text('That is all.'));
    expect((await run()).text).toBe('You spent most on rent, and here is why.');
    mockModel.mockResolvedValueOnce({ ...text('A long story. '.repeat(30)), finishReason: 'MAX_TOKENS' });
    expect((await run()).text).toMatch(/^A long story.*….*cut/s);
  });

  test('tells what it is doing, with what it found, and strange arguments do not stop it', async () => {
    const steps = [];
    const first = calls(['summarize_transactions', { ...june, category: 'Milk' }], ['summarize_transactions', { start_date: 5 }], ['ask_helper', { helper: 'nobody' }]);
    first.content.parts.unshift({ text: 'Let me look at June.' });
    mockModel.mockResolvedValueOnce(first).mockResolvedValueOnce(calls(milk)).mockResolvedValueOnce(text('Done'));
    await run({ onStep: (step) => steps.push(step), confirm: async () => false });
    const last = Object.values(Object.fromEntries(steps.map((s) => [s.id, s])));
    expect(last.map((s) => [s.state, s.label, s.detail, s.found])).toEqual([
      ['said', 'Let me look at June.', undefined, undefined],
      ['done', 'Adding up your records', '1 Jun 2026 to 30 Jun 2026, Milk', '2 entries, ₹150.3 spent'],
      ['failed', 'Adding up your records', '', undefined],
      ['failed', 'Studying this more closely', '', undefined],
      ['failed', 'Preparing the record', '', 'not saved'],
    ]);
    expect(steps.filter((s) => s.id === 2).map((s) => s.state)).toEqual(['doing', 'done']);
  });

  test('a helper works on its own, cannot write or ask others, and its results can be shown', async () => {
    let tried;
    mockModel.mockImplementation(async (request) => {
      if (request.job === 'think') {
        const names = request.tools[0].functionDeclarations.map((d) => d.name);
        expect(names).toEqual(['summarize_transactions', 'find_transactions', 'list_categories', 'list_todos', 'weight_history']);
        if (request.contents.length === 1) {
          expect(request.contents[0].parts[0].text).toBe('Study June');
          return calls(['summarize_transactions', { ...june, group_by: 'category' }], milk);
        }
        tried = request.contents[2].parts[1].functionResponse.response;
        return text('Rent is the most, see r1');
      }
      if (request.contents.length === 1) return calls(['ask_helper', { helper: 'spending_analyst', task: 'Study June' }]);
      if (request.contents.length === 3) {
        expect(request.contents[2].parts[0].functionResponse.response).toEqual({ findings: 'Rent is the most, see r1' });
        return calls(['show_chart', { title: 'June', result_id: 'r1' }]);
      }
      return text('Mostly rent');
    });
    const before = JSON.stringify(mockTree);
    const answer = await run();
    expect(answer.text).toBe('Mostly rent');
    expect(answer.blocks[0].rows[0]).toEqual({ name: 'Bills', values: [9000] });
    expect(tried.error).toMatch(/no tool/);
    expect(JSON.stringify(mockTree)).toBe(before);
  });

  test.each(["I'm looking into it.", 'Let me check your June spending…', 'One moment please', 'Nenu chustunnanu', 'Bir dakika'])('a promise is not an answer: %s', async (promise) => {
    const steps = [];
    mockModel.mockResolvedValueOnce(text(promise)).mockResolvedValueOnce(calls(['summarize_transactions', june])).mockResolvedValueOnce(text('You spent ₹9,150.30'));
    expect((await run({ onStep: (s) => steps.push(s) })).text).toBe('You spent ₹9,150.30');
    expect(steps[0]).toMatchObject({ state: 'said', label: promise });
    expect(mockModel.mock.calls[1][0].contents[2].parts[0].text).toMatch(/DONE/);
  });

  test('a promise after a look, or beside a chart, is not the end either', async () => {
    const beside = calls(['suggest_next', { questions: ['More?'] }]);
    beside.content.parts.unshift({ text: 'Let me put that on a chart so that you can see all of it at once' });
    mockModel
      .mockResolvedValueOnce(calls(['summarize_transactions', june]))
      .mockResolvedValueOnce(text("Now I'll compare it with May."))
      .mockResolvedValueOnce(beside)
      .mockResolvedValueOnce(text('May was lower.'));
    expect((await run()).text).toBe('May was lower.');
  });

  test('a short real answer stays, also when the question whether it is done gets no reply', async () => {
    mockModel.mockResolvedValueOnce(text('Namaste!')).mockResolvedValueOnce(text('DONE.'));
    expect((await run()).text).toBe('Namaste!');
    mockModel.mockResolvedValueOnce(text('Namaste!')).mockRejectedValueOnce(new Error('busy'));
    expect((await run()).text).toBe('Namaste!');
    mockModel.mockResolvedValueOnce(text('Which month?'));
    expect((await run()).text).toBe('Which month?');
  });

  test('a model that only promises gives a clear message, not a promise', async () => {
    mockModel.mockResolvedValue(text('I am looking into it'));
    await expect(run()).rejects.toThrow('AI: unfinished');
    expect(mockModel).toHaveBeenCalledTimes(4);
  });

  test('helpers that use up their calls leave the assistant enough to answer', async () => {
    mockModel.mockImplementation(async ({ job, contents, toolConfig }) => {
      if (job === 'think') return calls(['list_categories', {}]);
      if (toolConfig || contents.length > 1) return text('This is what I found.');
      return calls(...Array(6).fill(['ask_helper', { helper: 'researcher', task: 'x' }]));
    });
    expect((await run()).text).toBe('This is what I found.');
  });

  test('a change that is not right goes back with the words of the person, and only the new version is saved', async () => {
    const confirm = jest.fn().mockResolvedValueOnce({ change: 'it was 60' }).mockResolvedValueOnce(true);
    mockModel
      .mockResolvedValueOnce(calls(milk, ['add_transaction', { type: 'expense', amount: 70, category: 'Eggs' }]))
      .mockResolvedValueOnce(calls(['add_transaction', { type: 'expense', amount: 60, category: 'Milk' }]))
      .mockResolvedValueOnce(text('Saved ₹60 for milk.'));
    await run({ confirm });
    const answers = mockModel.mock.calls[1][0].contents[2].parts.map((p) => p.functionResponse.response);
    expect(answers[0]).toMatchObject({ status: 'change_wanted', their_words: 'it was 60' });
    expect(answers[1].status).toBe('not_shown'); // not asked about the eggs before the milk is right
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(Object.entries(records()['06_2026']).concat(Object.entries(records()['12_2026'] || {})).filter(([id]) => id.startsWith('new')).map(([, r]) => r.amount)).toEqual([60]);
  });

  test('only a clear yes saves', async () => {
    const before = JSON.stringify(mockTree);
    for (const reply of [undefined, {}, 'yes', { change: '' }]) {
      mockModel.mockResolvedValueOnce(calls(milk)).mockResolvedValueOnce(text('Okay'));
      await run({ confirm: async () => reply });
    }
    expect(JSON.stringify(mockTree)).toBe(before);
  });

  const wordsOf = (...queue) => ({ queue, waiting: () => queue.length > 0, take: () => queue.splice(0) });

  test('what the person writes meanwhile turns it around: old answers, charts and changes are dropped', async () => {
    const words = wordsOf();
    const confirm = jest.fn(async () => true);
    mockModel
      .mockResolvedValueOnce(calls(['summarize_transactions', { ...june, group_by: 'category' }]))
      .mockResolvedValueOnce(calls(['show_chart', { title: 'June', result_id: 'r1' }]))
      .mockImplementationOnce(async () => { words.queue.push('I meant May'); return calls(milk); })
      .mockImplementationOnce(async () => { words.queue.push('only milk'); return text('An answer about all of May.'); })
      .mockResolvedValueOnce(text('Milk in May was ₹30.'));
    expect(await run({ words, confirm })).toEqual({ text: 'Milk in May was ₹30.', blocks: [] });
    expect(confirm).not.toHaveBeenCalled();
    const { contents } = mockModel.mock.calls[4][0];
    expect(contents.slice(-2).map((c) => [c.role, c.parts[0].text])).toEqual([['user', 'I meant May'], ['user', 'only milk']]);
    expect(contents[contents.length - 3].parts[0].functionResponse.name).toBe('show_chart');
  });

  test('words that come while it is asked whether it is done take the place of that question', async () => {
    const words = wordsOf();
    mockModel
      .mockResolvedValueOnce(text('Namaste!'))
      .mockImplementationOnce(async () => { words.queue.push('and my to-dos?'); return text('DONE'); })
      .mockResolvedValueOnce(calls(['list_todos', {}]))
      .mockResolvedValueOnce(text('You have none.'));
    expect((await run({ words })).text).toBe('You have none.');
    expect(mockModel.mock.calls[2][0].contents.slice(0, 2).map((c) => c.parts[0].text)).toEqual(['q', 'and my to-dos?']);
    expect(JSON.stringify(mockModel.mock.calls[2][0].contents)).not.toContain('DONE');
  });

  test('a helper stops when the person writes, and a change being prepared is not shown', async () => {
    const words = wordsOf();
    const confirm = jest.fn(async () => true);
    mockModel.mockImplementation(async ({ job, contents }) => {
      if (job === 'think') { words.queue.push('stop that, just the total'); return calls(['list_categories', {}]); }
      if (contents.length === 1) return calls(['ask_helper', { helper: 'researcher', task: 'x' }], milk);
      return text('The total is ₹9,150.30.');
    });
    expect((await run({ words, confirm })).text).toBe('The total is ₹9,150.30.');
    expect(mockModel).toHaveBeenCalledTimes(3);
    expect(confirm).not.toHaveBeenCalled();
    const [helper, change] = mockModel.mock.calls[2][0].contents[2].parts.map((p) => p.functionResponse.response);
    expect(helper.error).toMatch(/something new/);
    expect(change.status).toBe('not_shown');
  });

  test('two changes at once are asked one after the other', async () => {
    let open = 0;
    const confirm = async () => { open += 1; expect(open).toBe(1); await new Promise((r) => setTimeout(r, 5)); open -= 1; return true; };
    mockModel.mockResolvedValueOnce(calls(milk, ['add_transaction', { type: 'expense', amount: 70, category: 'Eggs' }])).mockResolvedValueOnce(text('Both saved'));
    expect((await run({ confirm })).text).toBe('Both saved');
    expect(JSON.stringify(records()).match(/"new/g)).toHaveLength(2);
  });

  test('helpers that never finish cannot use up the day', async () => {
    mockModel.mockImplementation(async ({ job, contents }) => (job === 'think' || contents.length > 30
      ? calls(['list_categories', {}])
      : calls(...Array(6).fill(['ask_helper', { helper: 'savings_coach', task: 'x' }]))));
    await expect(run()).rejects.toThrow('AI: failed');
    expect(mockModel.mock.calls.length).toBeLessThanOrEqual(40);
  });

  const plan = (...states) => ['plan_work', { steps: states.map((state, i) => ({ task: `Part ${i + 1}`, state })) }];
  // The list grows with every step: what the model was told before its call number n (from 0).
  const heard = (n) => mockModel.mock.calls[0][0].contents[2 * n].parts;

  test('it does not stop while a part of its plan is open', async () => {
    const steps = [];
    mockModel
      .mockResolvedValueOnce(calls(plan('open', 'open'), ['summarize_transactions', june]))
      .mockResolvedValueOnce(text('June was ₹9,150.30, and that was mostly the rent of ₹9,000.'))
      .mockResolvedValueOnce(calls(plan('done', 'open'), milk))
      .mockResolvedValueOnce(calls(plan('done', 'done')))
      .mockResolvedValueOnce(text('June was ₹9,150.30, and the milk is saved.'));
    expect((await run({ onStep: (s) => steps.push(s) })).text).toBe('June was ₹9,150.30, and the milk is saved.');
    expect(heard(2)[0].text).toMatch(/open in your plan: Part 1; Part 2/);
    expect(steps.filter((s) => s.id === 'plan').map((s) => s.parts.map((p) => p.state).join())).toEqual(['open,open', 'done,open', 'done,done']);
    expect(JSON.stringify(records())).toContain('"new');
  });

  test('ticking off the plan after the answer does not replace the answer', async () => {
    const full = 'June was ₹9,150.30, and that was mostly the rent of ₹9,000.';
    mockModel
      .mockResolvedValueOnce(calls(plan('open'), ['summarize_transactions', june]))
      .mockResolvedValueOnce(text(full))
      .mockResolvedValueOnce(calls(plan('done')))
      .mockResolvedValueOnce(text('All finished.'));
    expect((await run()).text).toBe(full);
  });

  test('a plan that stays open, or is nonsense, cannot hold the answer back for ever', async () => {
    mockModel.mockResolvedValueOnce(calls(['plan_work', { steps: 'x' }], ['plan_work', { steps: [null, { task: 'A', state: '?' }] }])).mockResolvedValue(text('Here is what there is to say about June.'));
    expect((await run()).text).toBe('Here is what there is to say about June.');
    expect(mockModel).toHaveBeenCalledTimes(5);
    expect(heard(1).map((p) => p.functionResponse.response)).toEqual([{ error: expect.stringMatching(/steps/) }, expect.objectContaining({ open: ['A'] })]);
  });

  test('edits on the card are checked, saved, and told to the model', async () => {
    const confirm = async ({ revise, position }) => {
      expect(position).toEqual({ number: 1, of: 1 });
      await expect(revise({ amount: 'x' })).rejects.toThrow(/amount/);
      await expect(revise({ category: 'Petrol', subcategory: '' })).rejects.toThrow(/Bike/);
      await revise({ amount: '1,250', category: 'Petrol', subcategory: 'Car', date: '2026-05-20' });
      return true;
    };
    mockModel.mockResolvedValueOnce(calls(milk)).mockResolvedValueOnce(text('Saved ₹1,250 for petrol'));
    await run({ confirm });
    const added = Object.entries(records()['05_2026']).find(([id]) => id.startsWith('new'))[1];
    expect(added).toMatchObject({ type: 'expense', amount: 1250, category: 'Petrol', subCategory: 'Car' });
    expect(heard(1)[0].functionResponse.response).toMatchObject({ status: 'saved', edited_by_the_person: { category: 'Petrol' } });
    expect(heard(1)[0].functionResponse.response.record).toContainEqual({ label: 'Amount', value: '₹1,250' });
  });

  test('an edit that failed is not saved in part', async () => {
    const confirm = async ({ revise }) => { await revise({ amount: 0, note: 'half' }).catch(() => {}); return true; };
    mockModel.mockResolvedValueOnce(calls(milk)).mockResolvedValueOnce(text('Saved'));
    await run({ confirm });
    expect(Object.values(records()['06_2026']).pop()).toMatchObject({ amount: 50 });
    expect(JSON.stringify(records())).not.toContain('half');
  });

  test('it ends, also when the model never stops calling tools', async () => {
    mockModel.mockResolvedValue(calls(['list_categories', {}]));
    await expect(run()).rejects.toThrow('AI: failed');
    expect(mockModel).toHaveBeenCalledTimes(20);
    expect(mockModel.mock.calls[19][0].toolConfig.functionCallingConfig.mode).toBe('NONE');
  });
});

describe('chat', () => {
  let root;
  const button = (name) => [...document.querySelectorAll('button')].find((b) => b.textContent === name || b.getAttribute('aria-label') === name);
  const settle = () => act(async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 0)); });
  const click = async (name) => { await act(async () => button(name).click()); await settle(); };
  const type = async (value) => {
    const field = document.querySelector('textarea[aria-label="Your message"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  beforeEach(async () => {
    global.IS_REACT_ACT_ENVIRONMENT = true;
    const box = document.body.appendChild(document.createElement('div'));
    root = createRoot(box);
    await act(async () => root.render(<SubbaraoChat isOpen onClose={() => {}} selectedMonth={now()} />));
  });
  afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; });

  test('shows the record, saves it on Save, stores the chat, and takes a second question', async () => {
    mockModel.mockResolvedValueOnce(calls(milk)).mockResolvedValueOnce(text('Added **₹50** for milk'));
    await click('Add ₹50 for milk today');
    expect(document.body.textContent).toContain('Add this expense?');
    expect(JSON.stringify(records())).not.toContain('"new');
    await click('Save');
    expect(JSON.stringify(records())).toContain('"new');
    expect(document.querySelector('strong').textContent).toBe('₹50');
    expect(Object.values(mockTree.users.u1.sessions)[0].conversations[1].response).toBe('Added **₹50** for milk');

    mockModel.mockResolvedValueOnce(text('Second answer')).mockResolvedValueOnce(text('DONE'));
    await type('and now?');
    await click('Send');
    expect(document.body.textContent).toContain('Second answer');
    expect(mockModel.mock.calls[2][0].contents.slice(0, 3).map((c) => c.parts[0].text)).toEqual(['Add ₹50 for milk today', 'Added **₹50** for milk', 'and now?']);
  });

  test('shows what it is doing while it works, then the answer with its lists and headings', async () => {
    let answer;
    mockModel
      .mockResolvedValueOnce(calls(['summarize_transactions', june]))
      .mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    await type('explain June');
    await click('Send');
    expect(document.body.textContent).toContain('4 entries, ₹9,150.3 spent, ₹50,000 income');
    expect(document.querySelector('[role=status]').textContent).toBe('Putting the answer together…');
    await act(async () => answer(text('Mostly rent.\n\n### Why\n- **Rent** ₹9,000\n1. Pay early')));
    await settle();
    expect(document.querySelector('[role=status]')).toBeNull();
    expect([...document.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Why']);
    expect(document.body.textContent).toContain('•Rent ₹9,000');
    expect(document.body.textContent).not.toContain('###');
    await click('1 step in 1 s');
    expect(document.body.textContent).toContain('1 Jun 2026 to 30 Jun 2026');
  });

  test('a chart is drawn, kept with the chat, and there again when the chat is opened', async () => {
    mockModel
      .mockResolvedValueOnce(calls(['summarize_transactions', { ...june, group_by: 'month' }]))
      .mockResolvedValueOnce(calls(['show_chart', { title: 'By month', result_id: 'r1', value: 'both' }], ['suggest_next', { questions: ['And May?'] }]))
      .mockResolvedValueOnce(text('That was June'));
    await click('Compare this month with last month');
    const check = () => ['By month', 'Jun 2026', '₹9,150.3', '₹50,000', 'And May?'].forEach((t) => expect(document.body.textContent).toContain(t));
    check();
    await click('New chat');
    expect(document.body.textContent).not.toContain('By month');
    await click('Past chats');
    await act(async () => [...document.querySelectorAll('[role=button]')].find((b) => b.textContent.startsWith('Compare this month')).click());
    await settle();
    check();
  });

  test('past chats come 30 at a time, newest first, and a new message leaves the old ones alone', async () => {
    const sessions = {};
    for (let i = 10; i < 50; i += 1) sessions[`a${i}`] = { sessionNumber: i, title: `Chat ${i}`, conversationCount: 2, conversations: { 1: { conversationNumber: 1, query: 'q1', response: 'r1' }, 2: { conversationNumber: 2, query: 'q2', response: 'r2' } } };
    mockTree.users.u1.sessions = sessions;
    const titles = () => [...document.querySelectorAll('[role=button]')].map((b) => b.textContent).filter((t) => t.startsWith('Chat '));
    await click('Past chats');
    expect(titles()).toHaveLength(30);
    expect(titles()[0]).toMatch(/^Chat 49/);
    await click('Show older chats');
    expect(titles()).toHaveLength(40);
    expect(document.body.textContent).not.toContain('Show older chats');
    await act(async () => [...document.querySelectorAll('[role=button]')].find((b) => b.textContent.startsWith('Chat 49')).click());
    await settle();
    mockModel.mockResolvedValueOnce(text('Third')).mockResolvedValueOnce(text('DONE'));
    await type('q3');
    await click('Send');
    const chat = mockTree.users.u1.sessions.a49;
    expect(Object.keys(chat.conversations)).toEqual(['1', '2', '3']);
    expect(chat.conversations[3]).toMatchObject({ query: 'q3', response: 'Third', sessionNumber: 49 });
    expect(chat).toMatchObject({ title: 'Chat 49', conversationCount: 3 });
    expect(chat.conversations[1].response).toBe('r1');
  });

  test('a failure is shown with its reason, and the question can be sent again', async () => {
    mockModel.mockRejectedValueOnce(new (require('./callModel').AiError)('key_refused'));
    await type('total?');
    await click('Send');
    expect(document.querySelector('[role=alert]').textContent).toBe('AI: key_refused');
    expect(document.querySelector('textarea[aria-label="Your message"]').value).toBe('total?');
    mockModel.mockResolvedValueOnce(text('Fine')).mockResolvedValueOnce(text('DONE'));
    await click('Send');
    expect(document.body.textContent).toContain('Fine');
    expect(mockModel.mock.calls[1][0].contents.slice(0, 2).map((c) => c.parts[0].text)).toEqual(['total?', 'Fine']);
  });

  test('after Not right it asks what to change, and saves the new version', async () => {
    mockModel
      .mockResolvedValueOnce(calls(milk))
      .mockResolvedValueOnce(calls(['add_transaction', { type: 'expense', amount: 60, category: 'Milk' }]))
      .mockResolvedValueOnce(text('Saved ₹60 for milk.'));
    await click('Add ₹50 for milk today');
    await click('Not right');
    expect(document.body.textContent).toContain('What should I change?');
    expect(document.activeElement.getAttribute('aria-label')).toBe('Your message');
    expect(mockModel).toHaveBeenCalledTimes(1);
    await type('it was 60');
    await click('Send');
    expect(document.body.textContent).toContain('₹60');
    expect(JSON.stringify(records())).not.toContain('"new');
    await click('Save');
    expect(JSON.stringify(records()).match(/"new/g)).toHaveLength(1);
    expect(Object.values(mockTree.users.u1.sessions)[0].conversations[1]).toMatchObject({ query: 'Add ₹50 for milk today\nit was 60', response: 'Saved ₹60 for milk.' });
    mockModel.mockResolvedValueOnce(text('Which one?'));
    await type('next');
    await click('Send');
    expect(mockModel.mock.calls[3][0].contents.map((c) => c.role)).toEqual(['user', 'model', 'user']);
  });

  test('Leave it out saves nothing', async () => {
    mockModel.mockResolvedValueOnce(calls(milk)).mockResolvedValueOnce(text('Okay, I left it out.'));
    await click('Add ₹50 for milk today');
    await click('Not right');
    await click('Leave it out');
    expect(document.body.textContent).toContain('Okay, I left it out.');
    expect(JSON.stringify(records())).not.toContain('"new');
  });

  test('a message while it works changes its direction, and one that comes too late is the next question', async () => {
    let answer;
    const slow = () => new Promise((resolve) => { answer = resolve; });
    mockModel.mockImplementationOnce(slow).mockImplementationOnce(slow).mockResolvedValueOnce(text('And that is April, in full?'));
    await type('June?');
    await click('Send');
    await type('no, May');
    await click('Send');
    expect(document.body.textContent).toContain('no, May');
    await act(async () => answer(text('June was ₹9,150.')));
    await settle();
    expect(document.body.textContent).not.toContain('June was');
    expect(mockModel.mock.calls[1][0].contents.map((c) => c.parts[0].text)).toEqual(['June?', 'no, May']);
    let stored;
    mockSlow = new Promise((resolve) => { stored = resolve; });
    await act(async () => answer(text('Want May by week?')));
    await settle();
    expect(document.body.textContent).toContain('Want May by week?');
    // The answer is there, but the chat is not stored yet.
    await type('and April?');
    await click('Send');
    expect(mockModel).toHaveBeenCalledTimes(2);
    await act(async () => stored());
    await settle();
    expect(document.body.textContent).toContain('And that is April, in full?');
    expect(document.body.textContent.match(/and April\?/g)).toHaveLength(1);
    expect(mockModel.mock.calls[2][0].contents.map((c) => c.parts.map((p) => p.text))).toEqual([['June?', 'no, May'], ['Want May by week?'], ['and April?']]);
    expect(Object.values(mockTree.users.u1.sessions)).toHaveLength(1);
  });

  test('Stop gives back what it had not read yet', async () => {
    mockModel.mockImplementationOnce((request, signal) => new Promise((_, no) => { signal.addEventListener('abort', () => no(new Error('x'))); }));
    await type('June?');
    await click('Send');
    await type('no, May');
    await click('Send');
    await click('Stop');
    expect(document.body.textContent).toContain('Stopped.');
    expect(document.querySelector('textarea[aria-label="Your message"]').value).toBe('no, May');
    expect(button('Stop')).toBeUndefined();
  });

  test('the details can be edited on the card, and only a good value is saved', async () => {
    const label = (name) => [...document.querySelectorAll('label')].find((l) => l.textContent === name);
    const fillIn = async (name, value) => {
      const input = document.getElementById(label(name).htmlFor);
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };
    mockModel.mockResolvedValueOnce(calls(milk)).mockResolvedValueOnce(text('Saved ₹75 for milk'));
    await click('Add ₹50 for milk today');
    await click('Edit');
    expect(label('Subcategory')).toBeUndefined(); // milk has none
    await fillIn('Amount (₹)', '0');
    await click('Save');
    expect(document.querySelector('[role=alert]').textContent).toMatch(/above 0/);
    expect(JSON.stringify(records())).not.toContain('"new');
    await fillIn('Amount (₹)', '75');
    await fillIn('Note', 'two packets');
    await click('Save');
    const added = Object.values(records()).flatMap((month) => Object.entries(month)).filter(([id]) => id.startsWith('new'));
    expect(added).toHaveLength(1);
    expect(added[0][1]).toMatchObject({ amount: 75, category: 'Milk', description: 'two packets' });
  });

  test('Back leaves the record as it was', async () => {
    mockModel.mockResolvedValueOnce(calls(milk)).mockResolvedValueOnce(text('Saved'));
    await click('Add ₹50 for milk today');
    await click('Edit');
    await click('Back');
    expect(document.body.textContent).toContain('₹50');
    await click('Save');
    expect(JSON.stringify(records())).toContain('"amount":50,');
  });

  test('Stop at the question whether to save means no', async () => {
    mockModel.mockResolvedValueOnce(calls(milk));
    await click('Add ₹50 for milk today');
    await click('Stop');
    expect(document.body.textContent).toContain('Stopped.');
    expect(JSON.stringify(records())).not.toContain('"new');
  });
});
