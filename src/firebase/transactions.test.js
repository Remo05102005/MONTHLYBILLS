let mockDb = {};
jest.mock('./config', () => ({ realtimeDb: {}, auth: { currentUser: { uid: 'u1' } } }));
jest.mock('firebase/database', () => ({
  getDatabase: () => ({}),
  ref: (db, path) => path,
  get: async (path) => ({ val: () => mockDb[path] ?? null }),
}));

const day = (year, month) => new Date(year, month - 1, 10);
const put = (path, amount) => { mockDb[`users/u1/transactions/${path}`] = { [`id-${path}`]: { amount } }; };
let api;
beforeEach(() => {
  localStorage.clear();
  mockDb = {};
  jest.resetModules();
  api = require('./transactions');
  jest.spyOn(Date, 'now').mockImplementation(() => 1000);
});
afterEach(() => jest.restoreAllMocks());

const kept = () => Object.keys(localStorage).filter((name) => name.startsWith('savedCopy:')).map((name) => name.split('/')[1]);

test('a range is only known when each of its months is, also when a month is empty', async () => {
  put('12_2026', 5);
  await api.fetchTransactionsByDateRange('u1', day(2026, 12), day(2026, 12));
  expect(api.lastSeenRange('u1', day(2026, 11), day(2026, 12))).toBeUndefined();
  await api.getMonthReady('u1', day(2026, 11));
  expect(api.lastSeenRange('u1', day(2026, 11), day(2026, 12))).toEqual({ 'id-12_2026': { amount: 5 } });
  expect(api.lastSeenRange('u2', day(2026, 11), day(2026, 12))).toBeUndefined();
});

test('a month that is ready is not loaded again', async () => {
  put('11_2026', 1);
  await api.getMonthReady('u1', day(2026, 11));
  put('11_2026', 2);
  await api.getMonthReady('u1', day(2026, 11));
  expect(api.lastSeenRange('u1', day(2026, 11), day(2026, 11))).toEqual({ 'id-11_2026': { amount: 1 } });
});

test('the 12 months of a report stay, the oldest seen go first, and several years are not kept', async () => {
  await api.fetchTransactionsByDateRange('u1', day(2020, 1), day(2020, 3));
  Date.now.mockImplementation(() => 2000);
  await api.fetchTransactionsByDateRange('u1', day(2026, 1), day(2026, 12));
  expect(kept()).toHaveLength(14);
  for (let month = 1; month <= 12; month += 1) expect(kept()).toContain(`${String(month).padStart(2, '0')}_2026`);
  await api.fetchTransactionsByDateRange('u1', day(2021, 1), day(2025, 12));
  expect(kept().filter((path) => !/_202[06]$/.test(path))).toEqual([]);
});
