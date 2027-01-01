let mockDb = {};
let mockOffline = false;
jest.mock('./config', () => ({ realtimeDb: {}, auth: { currentUser: { uid: 'u1' } } }));
jest.mock('firebase/database', () => ({
  ref: (db, path) => path,
  get: async (path) => {
    if (mockOffline) throw new Error('Client is offline');
    if (path.endsWith('/trash')) {
      const items = Object.entries(mockDb).filter(([p]) => p.startsWith(`${path}/`)).map(([p, v]) => [p.slice(path.length + 1), v]);
      return { val: () => (items.length ? Object.fromEntries(items) : null) };
    }
    return { val: () => mockDb[path] ?? null };
  },
  update: async (base, changes) => Object.entries(changes).forEach(([p, v]) => { if (v === null) delete mockDb[`${base}/${p}`]; else mockDb[`${base}/${p}`] = v; }),
  remove: async (path) => { delete mockDb[path]; },
  runTransaction: async (path, change) => { const next = change(mockDb[path] ?? null); if (next !== undefined) mockDb[path] = next; return { snapshot: { val: () => mockDb[path] ?? null } }; },
}));
const { lastSeen, learn } = require('./outbox');
const { forgetSaved } = require('./savedCopy');
const { moveToTrash, getTrash, restoreFromTrash } = require('./trash');

const milk = { type: 'expense', category: 'Milk', amount: 45 };
const place = 'users/u1/transactions/12_2026/a';
beforeEach(() => {
  forgetSaved();
  localStorage.clear();
  mockDb = { [place]: milk, 'users/u1/transactions/12_2026/b': milk }; mockOffline = false;
});

test('a deleted record moves to the trash and can be put back unchanged', async () => {
  await moveToTrash('u1', 'transactions/12_2026/a');
  expect(mockDb[place]).toBeUndefined();
  expect(mockDb['users/u1/transactions/12_2026/b']).toEqual(milk);
  const [item] = await getTrash('u1');
  expect(item).toMatchObject({ id: 'a', from: 'transactions/12_2026/a', data: milk });
  await restoreFromTrash('u1', 'a');
  expect(mockDb[place]).toEqual(milk);
  expect(await getTrash('u1')).toEqual([]);
});

test('what is put back from Recently Deleted is in the saved copy of the phone at once', async () => {
  learn('u1', 'transactions/12_2026', { a: milk, b: milk });
  await moveToTrash('u1', 'transactions/12_2026/a');
  expect(Object.keys(lastSeen('u1', 'transactions/12_2026').value)).toEqual(['b']);
  await restoreFromTrash('u1', 'a');
  expect(lastSeen('u1', 'transactions/12_2026').value).toEqual({ a: milk, b: milk });
});

test('putting back never writes over something newer', async () => {
  await moveToTrash('u1', 'transactions/12_2026/a');
  mockDb[place] = { ...milk, amount: 60 };
  await restoreFromTrash('u1', 'a');
  expect(mockDb[place].amount).toBe(60);
});

test('without internet it uses the record as last seen, and refuses one it never saw', async () => {
  mockOffline = true;
  await expect(moveToTrash('u1', 'transactions/12_2026/b')).rejects.toThrow();
  expect(mockDb['users/u1/transactions/12_2026/b']).toEqual(milk);
  learn('u1', 'transactions/12_2026', { a: milk });
  await moveToTrash('u1', 'transactions/12_2026/a');
  expect(mockDb['users/u1/trash/a'].data).toEqual(milk);
  expect(mockDb[place]).toBeUndefined();
});

test('a path without an id is refused, and a record that is gone leaves nothing', async () => {
  for (const path of ['', 'todos', 'todos/', 'transactions/12_2026/', '/todos/a', 'todos//a']) {
    // eslint-disable-next-line no-await-in-loop
    await expect(moveToTrash('u1', path)).rejects.toThrow();
  }
  await moveToTrash('u1', 'todos/gone');
  expect(await getTrash('u1')).toEqual([]);
});

test('a delete that is not sent yet is undone without internet, and stays undone', async () => {
  const db = require('firebase/database');
  const { sendWaiting } = require('./outbox');
  learn('u1', 'transactions/12_2026', { a: milk, b: milk });
  const update = jest.spyOn(db, 'update').mockImplementation(() => new Promise(() => {})); // no internet
  moveToTrash('u1', 'transactions/12_2026/a');
  await Promise.resolve();
  expect(lastSeen('u1', 'transactions/12_2026').value).toEqual({ b: milk });
  mockOffline = true;
  restoreFromTrash('u1', 'a');
  await Promise.resolve();
  expect(lastSeen('u1', 'transactions/12_2026').value.a).toEqual(milk);
  const waiting = JSON.parse(localStorage.getItem('waiting:u1'))['transactions/12_2026/a'];
  expect(waiting).toMatchObject({ from: [milk, null], to: milk, also: { 'trash/a': null } });
  update.mockRestore();
  mockOffline = false;
  expect(await sendWaiting('u1')).toEqual({ sent: 0, refused: 0 });
  expect(mockDb[place]).toEqual(milk);
});
