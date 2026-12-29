import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';

// A small stand-in for Firebase: a tree in memory, and a model that follows a script.
let mockTree = {};
let mockSaveFails = null;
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
  get: async (path) => { const value = mockAt(String(path)) ?? null; return { val: () => value, exists: () => value !== null, forEach: (f) => Object.entries(value || {}).forEach(([key, v]) => { f({ key, val: () => v }); }) }; },
}));

const makeTools = require('./tools').default;
const runAgent = require('./agent').default;
const SubbaraoChat = require('../components/AIAssistant').default;

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).toISOString();
const now = () => new Date(2026, 5, 15, 10, 30);
const june = { start_date: '2026-06-01', end_date: '2026-06-30' };
const tools = () => makeTools({ uid: 'u1', now });
const tool = (name) => tools().find((t) => t.declaration.name === name);
const text = (t) => ({ content: { role: 'model', parts: [{ text: t }] } });
const calls = (...list) => ({ content: { role: 'model', parts: list.map(([name, args], i) => ({ functionCall: { name, args, id: `c${i}` }, ...(i === 0 && { thoughtSignature: 'sig' }) })) } });
const milk = ['add_transaction', { type: 'expense', amount: 50, category: 'milk' }];
const records = () => mockTree.users.u1.transactions;

beforeEach(() => {
  mockSaveFails = null;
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
    expect(await tool('summarize_transactions').run({ ...june, group_by: 'subcategory' })).toEqual({
      expenses: 9150.3, income: 50000, income_minus_expenses: 40849.7, count: 4,
      groups: [
        { name: 'Salary', expenses: 0, income: 50000, count: 1 },
        { name: 'Bills - Rent', expenses: 9000, income: 0, count: 1 },
        { name: 'Milk', expenses: 150.3, income: 0, count: 2 },
      ],
    });
  });

  test('records can be searched, and the widget token never leaves the app', async () => {
    const result = await tool('find_transactions').run({ ...june, text: 'RENT' });
    expect(result.found).toBe(1);
    expect(result.records[0]).toMatchObject({ id: 'b', date: '2026-06-02', amount: 9000, note: 'June rent' });
    expect(JSON.stringify(result)).not.toContain('secret');
  });

  test('the budget and the bills of this month can be read', async () => {
    mockTree.users.u1.plan = { budgets: { total: 10000, categories: { Milk: 100 } }, bills: { x: { name: 'Rent', amount: 9000, dueDay: 5 }, y: { name: 'Gas', amount: 900, dueDay: 10 } } };
    const result = await tool('budget_and_bills').run({});
    expect(result.budget).toMatchObject({ limit: 10000, spent: 9150.3, left: 849.7, days_left: 16 });
    expect(result.category_budgets).toEqual([{ name: 'Milk', limit: 100, spent: 150.3, left: -50.3 }]);
    expect(result.bills.map((b) => [b.name, b.paid, b.late])).toEqual([['Rent', true, false], ['Gas', false, true]]);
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
    expect(await run()).toBe('You spent ₹9,150.30');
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
    expect(await run()).toBe('Sorry');
    const answers = mockModel.mock.calls[1][0].contents[2].parts.map((p) => p.functionResponse.response.error);
    expect(answers).toEqual([expect.stringMatching(/no tool/), expect.stringMatching(/start_date/)]);
  });

  test('after a save, a later failure still says that it is saved', async () => {
    mockModel.mockResolvedValueOnce(calls(milk)).mockRejectedValueOnce(new Error('offline'));
    expect(await run()).toBe('Saved: ₹50 Milk.');
  });

  test('a save without an answer from the database is not told as failed', async () => {
    mockSaveFails = 'No answer from the database in time';
    mockModel.mockResolvedValueOnce(calls(milk)).mockRejectedValueOnce(new Error('offline'));
    expect(await run()).toMatch(/No answer from the database yet for: ₹50 Milk/);
  });

  test('it ends, also when the model never stops calling tools', async () => {
    mockModel.mockResolvedValue(calls(['list_categories', {}]));
    await expect(run()).rejects.toThrow('AI: failed');
    expect(mockModel).toHaveBeenCalledTimes(8);
    expect(mockModel.mock.calls[7][0].toolConfig.functionCallingConfig.mode).toBe('NONE');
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

    mockModel.mockResolvedValueOnce(text('Second answer'));
    await type('and now?');
    await click('Send');
    expect(document.body.textContent).toContain('Second answer');
    expect(mockModel.mock.calls[2][0].contents).toHaveLength(3);
  });

  test('a failure is shown with its reason, and the question can be sent again', async () => {
    mockModel.mockRejectedValueOnce(new (require('./callModel').AiError)('key_refused'));
    await type('total?');
    await click('Send');
    expect(document.querySelector('[role=alert]').textContent).toBe('AI: key_refused');
    expect(document.querySelector('textarea[aria-label="Your message"]').value).toBe('total?');
    mockModel.mockResolvedValueOnce(text('Fine'));
    await click('Send');
    expect(document.body.textContent).toContain('Fine');
    expect(mockModel.mock.calls[1][0].contents).toHaveLength(1);
  });

  test('Stop at the question whether to save means no', async () => {
    mockModel.mockResolvedValueOnce(calls(milk));
    await click('Add ₹50 for milk today');
    await click('Stop');
    expect(document.body.textContent).toContain('Stopped.');
    expect(JSON.stringify(records())).not.toContain('"new');
  });
});
