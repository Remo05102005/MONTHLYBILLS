let mockUid = 'u1';
const mockDb = {};
let mockRuns = 0;
jest.mock('./config', () => ({ realtimeDb: {}, auth: { get currentUser() { return mockUid && { uid: mockUid }; } } }));
jest.mock('firebase/database', () => ({
  ref: (db, path) => path,
  runTransaction: async (path, change) => {
    mockRuns += 1;
    const next = change(mockDb[path] ?? null);
    if (next === undefined) return { committed: false };
    mockDb[path] = next;
    return { committed: true };
  },
}));
const { saveSafely, sendWaiting, isAnyWaiting } = require('./outbox');

const milk = { type: 'expense', category: 'Milk', amount: 45 };
const never = () => new Promise(() => {});
beforeEach(() => { localStorage.clear(); mockUid = 'u1'; Object.keys(mockDb).forEach((k) => delete mockDb[k]); mockRuns = 0; jest.spyOn(console, 'error').mockImplementation(() => {}); });

test('a confirmed expense leaves no copy, and one without an answer keeps it', async () => {
  await saveSafely('u1', '12_2026/a', milk, async () => {});
  expect(isAnyWaiting('u1')).toBe(false);
  saveSafely('u1', '12_2026/b', milk, never);
  expect(isAnyWaiting('u1')).toBe(true);
  // While this visit is still sending it, coming back to Home must not touch it.
  expect(await sendWaiting('u1')).toBe(0);
  expect(mockRuns).toBe(0);
  expect(isAnyWaiting('u1')).toBe(true);
});

test('the next visit sends it once, only for the same account', async () => {
  localStorage.setItem('waitingExpenses:u1', JSON.stringify({ '12_2026/c': milk }));
  expect(await sendWaiting('u2')).toBe(0);
  expect(mockDb).toEqual({});
  expect(await sendWaiting('u1')).toBe(1);
  expect(mockDb).toEqual({ 'users/u1/transactions/12_2026/c': milk });
  expect(isAnyWaiting('u1')).toBe(false);
});

test('one that had arrived and was edited since is not written over', async () => {
  const edited = { ...milk, amount: 60 };
  mockDb['users/u1/transactions/12_2026/d'] = edited;
  localStorage.setItem('waitingExpenses:u1', JSON.stringify({ '12_2026/d': milk }));
  expect(await sendWaiting('u1')).toBe(0);
  expect(mockDb['users/u1/transactions/12_2026/d']).toEqual(edited);
  expect(isAnyWaiting('u1')).toBe(false);
});

test('a refused save drops the copy, but one refused after a logout keeps it', async () => {
  const refuse = async () => { throw new Error('PERMISSION_DENIED'); };
  await expect(saveSafely('u1', '12_2026/e', milk, refuse)).rejects.toThrow();
  expect(isAnyWaiting('u1')).toBe(false);
  await expect(saveSafely('u1', '12_2026/f', milk, async () => { mockUid = null; await refuse(); })).rejects.toThrow();
  expect(isAnyWaiting('u1')).toBe(true);
});

test('broken storage does not stop saving', async () => {
  localStorage.setItem('waitingExpenses:u1', '{broken');
  const save = jest.fn(async () => {});
  await saveSafely('u1', '12_2026/g', milk, save);
  expect(save).toHaveBeenCalled();
});
