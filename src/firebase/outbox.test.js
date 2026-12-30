let mockUid = 'u1';
let mockDb = {};
let mockOffline = false;
const mockUpdates = [];
jest.mock('./config', () => ({ realtimeDb: {}, auth: { get currentUser() { return mockUid && { uid: mockUid }; } } }));
jest.mock('firebase/database', () => ({
  ref: (db, path) => path,
  get: async (path) => { if (mockOffline) await new Promise(() => {}); return { val: () => mockDb[path] ?? null }; },
  update: async (path, step) => {
    mockUpdates.push(step);
    Object.entries(step).forEach(([name, value]) => {
      if (value === null) delete mockDb[`${path}/${name}`];
      else mockDb[`${path}/${name}`] = value;
    });
  },
}));

const milk = { type: 'expense', category: 'Milk', amount: 45 };
const A = 'transactions/12_2026/a';
const never = () => new Promise(() => {});
let box;
let copy;
/** Closes the app and opens it again: only what lies on the phone is left. */
const reopen = () => {
  jest.resetModules();
  box = require('./outbox');
  copy = require('./savedCopy');
};
beforeEach(() => {
  localStorage.clear();
  mockUid = 'u1';
  mockDb = {};
  mockOffline = false;
  mockUpdates.length = 0;
  jest.spyOn(console, 'error').mockImplementation(() => {});
  reopen();
});

test('a confirmed change leaves nothing waiting, and one without an answer waits', async () => {
  await box.saveSafely('u1', A, { to: milk, isNew: true }, async () => {});
  expect(box.isAnyWaiting('u1')).toBe(false);
  box.saveSafely('u1', A, { to: milk, isNew: true }, never);
  expect(box.isAnyWaiting('u1')).toBe(true);
  // While this visit is still sending it, coming back to the app must not send it again.
  expect(await box.sendWaiting('u1')).toEqual({ sent: 0, refused: 0 });
  expect(mockUpdates).toEqual([]);
  expect(box.isAnyWaiting('u1')).toBe(true);
});

test('the next visit sends it once, only for the same account', async () => {
  box.saveSafely('u1', A, { to: milk, isNew: true }, never);
  reopen();
  await box.sendWaiting('u2');
  expect(mockDb).toEqual({});
  expect(await box.sendWaiting('u1')).toEqual({ sent: 1, refused: 0 });
  expect(await box.sendWaiting('u1')).toEqual({ sent: 0, refused: 0 });
  expect(mockDb).toEqual({ [`users/u1/${A}`]: milk });
  expect(box.isAnyWaiting('u1')).toBe(false);
});

test('expenses that the version before left waiting are sent too', async () => {
  localStorage.setItem('waitingExpenses:u1', JSON.stringify({ '12_2026/a': milk }));
  expect(box.isAnyWaiting('u1')).toBe(true);
  box.saveSafely('u1', 'todos/t', { to: { title: 'x' }, isNew: true }, never);
  reopen();
  await box.sendWaiting('u1');
  expect(mockDb).toEqual({ [`users/u1/${A}`]: milk, 'users/u1/todos/t': { title: 'x' } });
  expect(localStorage.getItem('waitingExpenses:u1')).toBeNull();
});

test('an expense added, changed and moved without internet arrives once, as it was last', async () => {
  box.learn('u1', 'transactions/12_2026', null);
  box.saveSafely('u1', A, { to: milk, isNew: true }, never);
  box.saveSafely('u1', A, { to: { ...milk, amount: 60 } }, never);
  const moved = { ...milk, amount: 70 };
  box.saveSafely('u1', A, { to: null, also: { 'transactions/01_2027/a': moved } }, never);
  reopen();
  expect(box.lastSeen('u1', 'transactions/12_2026').value).toEqual({});
  expect(box.lastSeen('u1', 'transactions/01_2027').value).toEqual({ a: moved });
  await box.sendWaiting('u1');
  expect(mockDb).toEqual({ 'users/u1/transactions/01_2027/a': moved });
  expect(box.isAnyWaiting('u1')).toBe(false);
});

test('moved there and back and then deleted, it is in neither month', async () => {
  mockDb[`users/u1/${A}`] = milk;
  box.learn('u1', 'transactions/12_2026', { a: milk });
  box.learn('u1', 'transactions/01_2027', null);
  const B = 'transactions/01_2027/a';
  box.saveSafely('u1', A, { to: null, also: { [B]: { ...milk, amount: 1 } } }, never);
  box.saveSafely('u1', B, { to: null, also: { [A]: { ...milk, amount: 2 } } }, never);
  expect(box.lastSeen('u1', 'transactions/12_2026').value).toEqual({ a: { ...milk, amount: 2 } });
  box.saveSafely('u1', A, { to: null }, never);
  reopen();
  expect(box.lastSeen('u1', 'transactions/12_2026').value).toEqual({});
  expect(box.lastSeen('u1', 'transactions/01_2027').value ?? {}).toEqual({});
  await box.sendWaiting('u1');
  expect(mockDb).toEqual({});
  expect(box.isAnyWaiting('u1')).toBe(false);
});

test('changed again after a move, the later change stays', async () => {
  mockDb[`users/u1/${A}`] = milk;
  box.learn('u1', 'transactions/12_2026', { a: milk });
  box.saveSafely('u1', A, { to: null, also: { 'transactions/01_2027/a': milk } }, never);
  reopen();
  const later = { ...milk, amount: 90 };
  await box.saveSafely('u1', 'transactions/01_2027/a', { to: later }, async () => { mockDb['users/u1/transactions/01_2027/a'] = later; });
  await box.sendWaiting('u1');
  expect(mockDb).toEqual({ 'users/u1/transactions/01_2027/a': later });
});

test('what is newer in the database is not written over', async () => {
  const other = { ...milk, amount: 99 };
  box.learn('u1', 'transactions/12_2026', { a: milk, b: milk });
  box.saveSafely('u1', A, { to: { ...milk, amount: 60 } }, never);
  box.saveSafely('u1', 'transactions/12_2026/b', { to: null }, never);
  reopen();
  mockDb = { [`users/u1/${A}`]: other, 'users/u1/transactions/12_2026/b': other };
  expect(await box.sendWaiting('u1')).toEqual({ sent: 0, refused: 2 });
  expect(mockDb).toEqual({ [`users/u1/${A}`]: other, 'users/u1/transactions/12_2026/b': other });
  expect(box.isAnyWaiting('u1')).toBe(false);
});

test('a record deleted elsewhere does not come back through an old change', async () => {
  box.learn('u1', 'todos', { t: { title: 'x' } });
  box.saveSafely('u1', 'todos/t', { changes: { completed: true } }, never);
  reopen();
  expect(await box.sendWaiting('u1')).toEqual({ sent: 0, refused: 1 });
  expect(mockDb).toEqual({});
});

test('ticking a task that an earlier visit could not send keeps its title', async () => {
  box.saveSafely('u1', 'todos/t', { to: { title: 'Pay', completed: false }, isNew: true }, never);
  reopen();
  const onlyTheTick = jest.fn();
  await box.saveSafely('u1', 'todos/t', { changes: { completed: true } }, onlyTheTick);
  expect(onlyTheTick).not.toHaveBeenCalled();
  expect(mockDb).toEqual({ 'users/u1/todos/t': { title: 'Pay', completed: true } });
  expect(box.isAnyWaiting('u1')).toBe(false);
});

test('a change made while an older version is being sent wins', async () => {
  box.saveSafely('u1', 'todos/t', { to: { title: 'old' }, isNew: true }, never);
  reopen();
  const send = box.sendWaiting('u1');
  box.saveSafely('u1', 'todos/t', { changes: { title: 'new' } }, never);
  expect(await send).toEqual({ sent: 0, refused: 0 });
  expect(mockDb).toEqual({ 'users/u1/todos/t': { title: 'new' } });
});

test('the list shows waiting changes, and not twice once they arrived', () => {
  const list = { a: milk, b: { ...milk, amount: 5 } };
  box.learn('u1', 'transactions/12_2026', list);
  box.saveSafely('u1', A, { to: null }, never);
  box.saveSafely('u1', 'transactions/12_2026/c', { to: milk, isNew: true }, never);
  const expected = { b: list.b, c: milk };
  expect(box.withWaiting('u1', 'transactions/12_2026', list)).toEqual(expected);
  expect(box.withWaiting('u1', 'transactions/12_2026', expected)).toEqual(expected);
});

test('settings are one record', async () => {
  mockDb['users/u1/settings'] = { height: 170, gender: 'male' };
  box.learn('u1', 'settings', { gender: 'male', height: 170 });
  box.saveSafely('u1', 'settings', { changes: { height: 172 } }, never);
  reopen();
  expect(box.lastSeen('u1', 'settings').value).toEqual({ height: 172, gender: 'male' });
  await box.sendWaiting('u1');
  expect(mockDb['users/u1/settings']).toEqual({ height: 172, gender: 'male' });
});

test('a refused save drops the copy, but one refused after a logout keeps it', async () => {
  const refuse = async () => { throw new Error('PERMISSION_DENIED'); };
  await expect(box.saveSafely('u1', A, { to: milk, isNew: true }, refuse)).rejects.toThrow();
  expect(box.isAnyWaiting('u1')).toBe(false);
  await expect(box.saveSafely('u1', A, { to: milk, isNew: true }, async () => { mockUid = null; await refuse(); })).rejects.toThrow();
  expect(box.isAnyWaiting('u1')).toBe(true);
});

test('a full phone gives up the saved copy and keeps the change', () => {
  box.learn('u1', 'todos', { t: { title: 'x' } });
  const real = Storage.prototype.setItem;
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(function set(name, value) {
    if (Object.keys(localStorage).some((n) => n.startsWith('savedCopy:'))) throw new Error('QuotaExceededError');
    real.call(this, name, value);
  });
  box.saveSafely('u1', A, { to: milk, isNew: true }, never);
  Storage.prototype.setItem.mockRestore();
  expect(box.isAnyWaiting('u1')).toBe(true);
});

test('broken or missing storage does not stop saving', async () => {
  localStorage.setItem('waiting:u1', '{broken');
  const save = jest.fn(async () => {});
  await box.saveSafely('u1', A, { to: milk, isNew: true }, save);
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('off'); });
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('off'); });
  await box.saveSafely('u1', A, { to: milk, isNew: true }, save);
  expect(save).toHaveBeenCalledTimes(2);
  jest.restoreAllMocks();
});

test('the phone keeps the last months only, and nothing after a logout', () => {
  for (let year = 2001; year <= 2015; year += 1) box.learn('u1', `transactions/01_${year}`, { a: milk });
  expect(Object.keys(localStorage)).toHaveLength(14);
  copy.forgetSaved();
  mockUid = null;
  box.learn('u1', 'todos', { t: { title: 'late answer' } });
  expect(localStorage).toHaveLength(0);
});
