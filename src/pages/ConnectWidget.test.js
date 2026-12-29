import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// A small stand-in for Firebase: a signed-in user and a database in memory.
const mockDb = {};
const mockAuth = { user: null, listener: null };
let mockRefuse = null;
let mockOffline = null;

jest.mock('../firebase/config', () => ({ auth: {}, realtimeDb: {} }));
jest.mock('react-redux', () => ({ useDispatch: () => () => {} }));
jest.mock('../store/transactionSlice', () => ({ resetTransactions: () => ({}) }));
jest.mock('../store/todoSlice', () => ({ resetTodos: () => ({}) }));
jest.mock('../firebase/customSubcategories', () => ({
  getCustomSubcategories: async (uid, category) => (category === 'Milk' ? [{ name: 'Curd' }] : []),
}));
jest.mock('firebase/auth', () => ({
  onAuthStateChanged: (auth, listener) => { mockAuth.listener = listener; listener(mockAuth.user); return () => {}; },
  createUserWithEmailAndPassword: async () => { mockAuth.user = { uid: 'u2', email: 'new@example.com' }; mockAuth.listener(mockAuth.user); },
  signInWithEmailAndPassword: async () => { mockAuth.user = { uid: 'u1', email: 'me@example.com' }; mockAuth.listener(mockAuth.user); },
}));
jest.mock('firebase/database', () => ({
  ref: (db, path) => path,
  set: async (path, value) => { if (mockRefuse && path.startsWith(mockRefuse)) throw new Error('PERMISSION_DENIED: Permission denied'); mockDb[path] = value; },
  remove: async (path) => { delete mockDb[path]; },
  get: async (path) => {
    if (mockOffline && path.startsWith(mockOffline)) throw new Error('Client is offline');
    const inside = Object.keys(mockDb).filter((k) => k.startsWith(`${path}/`));
    const value = mockDb[path] ?? (inside.length ? Object.fromEntries(inside.map((k) => [k.slice(path.length + 1), mockDb[k]])) : null);
    return { val: () => value, exists: () => value !== null };
  },
}));

const { AuthProvider } = require('../contexts/AuthContext');
const PrivateRoute = require('../components/auth/PrivateRoute').default;
const Login = require('../components/auth/Login').default;
const Signup = require('../components/auth/Signup').default;
const ConnectWidget = require('./ConnectWidget').default;

const TOKEN = 'ab'.repeat(20);
let root, box;
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const open = async (path) => {
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  await act(async () => root.render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/" element={<PrivateRoute><p>Home page</p></PrivateRoute>} />
          <Route path="/connect-widget" element={<PrivateRoute><ConnectWidget /></PrivateRoute>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  ));
  await settle();
};
const button = (word) => [...box.querySelectorAll('button')].find((b) => b.textContent.includes(word));
const press = async (word) => { await act(async () => button(word).click()); await settle(); };
const signIn = async () => { await act(async () => box.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))); await settle(); };

beforeAll(() => { global.IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { Object.keys(mockDb).forEach((k) => delete mockDb[k]); mockAuth.user = null; mockRefuse = null; mockOffline = null; jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { await act(async () => root.unmount()); box.remove(); jest.restoreAllMocks(); });

test('signing in from the widget connects it, with all categories', async () => {
  await open(`/connect-widget#${TOKEN}`);
  expect(box.textContent).toContain('Signing in lets the widget');
  await signIn();
  expect(box.textContent).toContain('Connected. Go back to your Home screen. If the widget still says Connect, tap ↻ on it.');
  expect(mockDb[`widgetOwners/${TOKEN}`]).toBe('u1');
  const { uid, categories } = mockDb[`widgets/${TOKEN}`];
  expect(uid).toBe('u1');
  expect(categories.map((c) => c.name)).toEqual(['Milk', 'Vegetables', 'Fruits', 'Groceries', 'Chicken', 'Eggs', 'Petrol', 'Bills', 'Others']);
  expect(categories[0].subs).toEqual(['Curd']);
  expect(categories[6].subs).toEqual(['Bike', 'Scooty', 'Car']);
  expect(categories[8].subs).toEqual(['Other']);
});

test('someone already signed in is asked first, and can revoke', async () => {
  mockAuth.user = { uid: 'u1', email: 'me@example.com' };
  await open(`/connect-widget#${TOKEN}`);
  expect(Object.keys(mockDb)).toHaveLength(0);
  await press('Continue as me@example.com');
  expect(mockDb[`widgetOwners/${TOKEN}`]).toBe('u1');
  expect(button('Continue as')).toBeUndefined();
  await press('Disconnect widget');
  expect(Object.keys(mockDb)).toHaveLength(0);
  // Changing one's mind in the same tab
  await press('Continue as me@example.com');
  expect(mockDb[`widgetOwners/${TOKEN}`]).toBe('u1');
});

test('a refusal leaves nothing behind', async () => {
  mockAuth.user = { uid: 'u1', email: 'me@example.com' };
  mockRefuse = 'widgetOwners';
  await open(`/connect-widget#${TOKEN}`);
  await press('Continue as');
  expect(box.textContent).toContain('It may belong to another account');
  expect(Object.keys(mockDb)).toHaveLength(0);
});

test('with no internet a widget is not reported as disconnected', async () => {
  mockAuth.user = { uid: 'u1', email: 'me@example.com' };
  await open(`/connect-widget#${TOKEN}`);
  await press('Continue as');
  mockOffline = 'widgetOwners';
  await press('Disconnect widget');
  expect(box.textContent).toContain('That did not work');
  expect(mockDb[`users/u1/widgetTokens/${TOKEN}`]).toBeDefined();
  expect(button('Disconnect widget')).toBeDefined();
});

test('coming from the Android app, there is a way back to it', async () => {
  const back = () => [...box.querySelectorAll('a')].find((a) => a.textContent.includes('Back to the widget app'));
  await open(`/connect-widget?from=app#${TOKEN}`);
  await signIn();
  expect(box.textContent).toContain('Connected. Your widget is ready.');
  expect(back().getAttribute('href')).toMatch(/^intent:.*package=com\.remo\.aadhayavyaya\.widget;end$/);
});

test('a new account from the widget is asked, then connected', async () => {
  await open(`/connect-widget?from=app#${TOKEN}`);
  await act(async () => [...box.querySelectorAll('a')].find((a) => a.textContent.includes('Sign Up')).click());
  await signIn();
  expect(mockDb[`widgetOwners/${TOKEN}`]).toBeUndefined();
  await press('Continue as new@example.com');
  expect(mockDb[`widgetOwners/${TOKEN}`]).toBe('u2');
});

test('backups hold no widget keys', () => {
  const { withoutWidgetKeys } = require('../services/notificationService');
  const users = { u1: { widgetTokens: { [TOKEN]: 'x' }, transactions: { '12_2026': { w1: { amount: 45, widgetToken: TOKEN } } }, list: [1, null] } };
  const clean = withoutWidgetKeys(users);
  expect(JSON.stringify(clean)).not.toContain(TOKEN);
  expect(clean.u1.transactions['12_2026'].w1.amount).toBe(45);
  expect(clean.u1.list).toEqual([1, null]);
});

test('an ordinary sign-in still opens Home', async () => {
  await open('/');
  expect(box.textContent).not.toContain('Signing in lets the widget');
  await signIn();
  expect(box.textContent).toContain('Home page');
  expect(Object.keys(mockDb)).toHaveLength(0);
});
