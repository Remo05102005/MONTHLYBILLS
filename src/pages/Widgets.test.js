import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';

// A small stand-in for Firebase: a database in memory.
const mockDb = {};
let mockUrl = '';
let mockFail = null;

jest.mock('../constants/widget', () => ({ __esModule: true, get ANDROID_APP_URL() { return mockUrl; } }));
jest.mock('../contexts/AuthContext', () => {
  const user = { uid: 'u1', email: 'me@example.com' };
  return { useAuth: () => ({ currentUser: user }) };
});
jest.mock('../firebase/config', () => ({ realtimeDb: {} }));
jest.mock('../firebase/customSubcategories', () => ({ getCustomSubcategories: async () => [] }));
jest.mock('firebase/database', () => ({
  ref: (db, path) => path,
  set: async (path, value) => { mockDb[path] = value; },
  remove: async (path) => { if (mockFail === 'remove') throw new Error('offline'); delete mockDb[path]; },
  get: async (path) => {
    if (mockFail === 'get') throw new Error('offline');
    const inside = Object.keys(mockDb).filter((k) => k.startsWith(`${path}/`));
    const value = mockDb[path] ?? (inside.length ? Object.fromEntries(inside.map((k) => [k.slice(path.length + 1), mockDb[k]])) : null);
    return { val: () => value, exists: () => value !== null };
  },
}));

const Widgets = require('./Widgets').default;

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0 Mobile';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)';
const COMPUTER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
const URL = 'https://example.com/app';
let root, box;
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const open = async (agent = ANDROID) => {
  jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(agent);
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  await act(async () => root.render(<Widgets />));
  await settle();
};
// The dialog is drawn outside the page's own box, so these look in the whole document.
const button = (word) => [...document.querySelectorAll('button, a')].find((b) => b.textContent === word);
const press = async (word) => { await act(async () => button(word).click()); await settle(); };
const connect = (token) => {
  mockDb[`users/u1/widgetTokens/${token}`] = '2026-01-01';
  mockDb[`widgetOwners/${token}`] = 'u1';
  mockDb[`widgets/${token}`] = { uid: 'u1' };
};

beforeAll(() => { global.IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { Object.keys(mockDb).forEach((k) => delete mockDb[k]); mockUrl = ''; mockFail = null; jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { await act(async () => root.unmount()); box.remove(); jest.restoreAllMocks(); });

test('without an app address it says so and shows no button for it', async () => {
  await open();
  expect(box.textContent).toContain('The Android app with this widget is being prepared');
  expect(button('Download the widget app')).toBeUndefined();
  expect(box.querySelector('ol')).toBeNull();
  expect(box.textContent).toContain('No widget is connected.');
  expect(button('Disconnect')).toBeUndefined();
});

test('with an app address it shows the button and three steps', async () => {
  mockUrl = URL;
  await open();
  expect(button('Download the widget app').getAttribute('href')).toBe(URL);
  expect(box.querySelectorAll('ol li')).toHaveLength(3);
  expect(box.textContent).not.toContain('being prepared');
  expect(box.textContent).not.toContain('The widget is for Android phones');
});

test.each([['an iPhone', IPHONE, false], ['a computer', COMPUTER, true]])('on %s it says that the widget is for Android phones', async (name, agent, hasButton) => {
  mockUrl = URL;
  await open(agent);
  expect(box.textContent).toContain('The widget is for Android phones');
  expect(Boolean(button('Download the widget app'))).toBe(hasButton);
});

test('each size has its own preview', async () => {
  await open();
  const preview = () => box.querySelector('svg[role="img"]').getAttribute('aria-label');
  for (const [name, cells] of [['Small', '2 by 2'], ['Wide', '4 by 2'], ['Tall', '2 by 4'], ['Large', '4 by 4']]) {
    await press(name);
    expect(preview()).toBe(`${name} widget on a Home screen, ${cells} cells`);
  }
});

test('disconnecting asks first, then removes every widget', async () => {
  connect('ab'.repeat(20));
  connect('cd'.repeat(20));
  await open();
  expect(box.textContent).toContain('2 widgets are connected.');
  await press('Disconnect all');
  expect(document.body.textContent).toContain('Disconnect 2 widgets?');
  await press('Cancel');
  expect(Object.keys(mockDb)).toHaveLength(6);
  await press('Disconnect all');
  await press('Yes, disconnect');
  expect(Object.keys(mockDb)).toHaveLength(0);
  expect(box.textContent).toContain('Disconnected.');
  expect(box.textContent).toContain('No widget is connected.');
});

test('a failed disconnect says so and keeps the widget listed', async () => {
  connect('ab'.repeat(20));
  mockFail = 'remove';
  await open();
  await press('Disconnect');
  await press('Yes, disconnect');
  expect(box.textContent).toContain('Could not disconnect.');
  expect(box.textContent).toContain('1 widget is connected.');
});

test('a failed load can be tried again', async () => {
  connect('ab'.repeat(20));
  mockFail = 'get';
  await open();
  expect(box.textContent).toContain('Could not load your widgets.');
  expect(box.textContent).not.toContain('No widget is connected.');
  mockFail = null;
  await press('Try again');
  expect(box.textContent).toContain('1 widget is connected.');
});
