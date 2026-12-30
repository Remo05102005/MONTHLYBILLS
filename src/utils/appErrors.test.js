const mockUpdate = jest.fn(async () => {});
const mockAuth = { currentUser: null };
jest.mock('../firebase/config', () => ({ auth: mockAuth, realtimeDb: {} }));
jest.mock('firebase/auth', () => ({ onAuthStateChanged: () => {} }));
jest.mock('firebase/database', () => ({ ref: (_, path) => path, increment: (n) => `+${n}`, update: (...args) => mockUpdate(...args) }));

let errors;
beforeEach(() => {
  localStorage.clear();
  mockAuth.currentUser = null;
  jest.resetModules();
  mockUpdate.mockReset().mockResolvedValue();
  errors = require('./appErrors');
});

const crash = (message, extra) => Object.assign(new TypeError(message), {
  stack: `TypeError: ${message}\n at a (https://x.app/static/js/main.1a2b.js:2:345)\n at b (https://x.app/static/js/123.9f.chunk.js:1:22)`,
  ...extra,
});

test('a note keeps where it broke, and nothing private', () => {
  for (const message of [
    "Cannot read properties of undefined (reading 'Milk 450')",
    'Unexpected token \'A\', "Asha 98765 a@b.com" is not valid JSON',
    "Cannot access 'Asha' before initialization",
    'Rent 8000 for Asha AIzaSyKEY',
  ]) {
    const note = errors.describe(crash(message, { code: 'Asha 8000' }), '/weight');
    expect(note).toMatchObject({ kind: 'TypeError', page: '/weight', where: 'main.1a2b.js:2:345 123.9f.chunk.js:1:22' });
    expect(JSON.stringify(note)).not.toMatch(/Milk|450|Asha|98765|@|8000|AIza/);
  }
  expect(errors.describe(crash('x', { name: 'Asha' }), '/a@b.com')).toMatchObject({ kind: 'Error', what: 'other', page: 'other' });
  expect(errors.describe(crash('x', { code: 'auth/network-request-failed' })).what).toBe('auth/network-request-failed');
  expect(errors.describe(undefined).kind).toBe('Error');
});

test('a crash before signing in is sent after it, once', async () => {
  errors.recordError(crash('t is not a function'));
  errors.recordError(crash('t is not a function'));
  expect(mockUpdate).not.toHaveBeenCalled();
  mockAuth.currentUser = { uid: 'u1' };
  await errors.sendErrors();
  await errors.sendErrors();
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  const [path, note] = mockUpdate.mock.calls[0];
  expect(path).toMatch(/^users\/u1\/appErrors\/[a-z0-9]+$/);
  expect(note).toMatchObject({ what: 'is not a function', count: '+1' });
  expect(localStorage.length).toBe(0);
});

test('a note that could not be sent waits', async () => {
  mockAuth.currentUser = { uid: 'u1' };
  mockUpdate.mockRejectedValueOnce(new Error('offline'));
  errors.recordError(crash('t is not a function'));
  await new Promise((r) => setTimeout(r, 0));
  expect(localStorage.length).toBe(1);
  await errors.sendErrors();
  expect(localStorage.length).toBe(0);
});

test('a page that fails again and again does not fill the phone', () => {
  for (let i = 0; i < 50; i += 1) errors.recordError(crash('x', { stack: `/static/js/main.1.js:1:${i}` }));
  expect(Object.keys(JSON.parse(localStorage.getItem('waitingAppErrors')))).toHaveLength(10);
});
