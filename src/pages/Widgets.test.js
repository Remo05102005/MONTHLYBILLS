import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';

// A small stand-in for Firebase: a database in memory.
const mockDb = {};
let mockUrl = '';
let mockFail = null;
const mockRemoved = [];

jest.mock('../constants/widget', () => ({ __esModule: true, get ANDROID_APP_URL() { return mockUrl; }, ANDROID_VERSION_URL: '/download/version.json' }));
jest.mock('../contexts/AuthContext', () => {
  const user = { uid: 'u1', email: 'me@example.com' };
  return { useAuth: () => ({ currentUser: user }) };
});
jest.mock('../firebase/config', () => ({ realtimeDb: {} }));
jest.mock('../firebase/customSubcategories', () => ({ getCustomSubcategories: async () => [] }));
jest.mock('firebase/database', () => ({
  ref: (db, path) => path,
  set: async (path, value) => { mockDb[path] = value; },
  remove: async (path) => { mockRemoved.push(path); if (mockFail === 'remove') throw new Error('offline'); delete mockDb[path]; },
  get: async (path) => {
    if (mockFail === 'silent') return new Promise(() => {});
    if (mockFail === 'denied' && path.startsWith('widgetOwners')) throw new Error('PERMISSION_DENIED: Permission denied');
    if (mockFail === 'owner' && path.startsWith('widgetOwners')) throw new Error('network');
    if (mockFail === 'get') throw new Error('offline');
    const inside = Object.keys(mockDb).filter((k) => k.startsWith(`${path}/`));
    const value = mockDb[path] ?? (inside.length ? Object.fromEntries(inside.map((k) => [k.slice(path.length + 1), mockDb[k]])) : null);
    return { val: () => value, exists: () => value !== null };
  },
}));

const Widgets = require('./Widgets').default;

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0 Mobile';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)';
const IN_APP = `${ANDROID} AadhayavyayaApp/1.2`;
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
const answerVersion = (text) => {
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => JSON.parse(text) }));
};
const connect = (token, date = '2026-01-01T09:05:00') => {
  mockDb[`users/u1/widgetTokens/${token}`] = date;
  mockDb[`widgetOwners/${token}`] = 'u1';
  mockDb[`widgets/${token}`] = { uid: 'u1' };
};

beforeAll(() => { global.IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { Object.keys(mockDb).forEach((k) => delete mockDb[k]); mockUrl = ''; mockFail = null; mockRemoved.length = 0; answerVersion('<!doctype html>'); jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterAll(() => { delete global.fetch; });
afterEach(async () => { await act(async () => root.unmount()); box.remove(); jest.restoreAllMocks(); });

test('without an app address it says so and shows no button for it', async () => {
  await open();
  expect(box.textContent).toContain('The Android app with this widget is being prepared');
  expect(button('Download the Android app')).toBeUndefined();
  expect(box.querySelector('ol')).toBeNull();
  expect(box.textContent).toContain('No widget is connected.');
  expect(button('Disconnect')).toBeUndefined();
});

test('with an app address it shows the button and three steps', async () => {
  mockUrl = URL;
  await open();
  expect(button('Download the Android app').getAttribute('href')).toBe(URL);
  expect(box.querySelectorAll('ol li')).toHaveLength(3);
  expect(box.textContent).not.toContain('being prepared');
  expect(box.textContent).not.toContain('The widget is for Android phones');
});

test.each([['an iPhone', IPHONE, false], ['a computer', COMPUTER, true]])('on %s it says that the widget is for Android phones', async (name, agent, hasButton) => {
  mockUrl = URL;
  await open(agent);
  expect(box.textContent).toContain('The widget is for Android phones');
  expect(Boolean(button('Download the Android app'))).toBe(hasButton);
});

test('in the Android app it offers what the app can do, and no download', async () => {
  mockUrl = URL;
  await open(IN_APP);
  expect(button('Download the Android app')).toBeUndefined();
  expect(button('Add widget to Home screen').getAttribute('href')).toBe('aadhayavyaya://add-widget');
  expect(button('Widget settings').getAttribute('href')).toBe('aadhayavyaya://widget');
  expect(button('Check for app updates').getAttribute('href')).toBe('aadhayavyaya://update');
  expect(box.textContent).toContain('Version 1.2');
  expect(box.textContent).toContain('No widget is connected.');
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
  expect(box.querySelectorAll('ul li')).toHaveLength(2);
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
  expect(box.querySelectorAll('ul li')).toHaveLength(1);
});

test('a failed load can be tried again', async () => {
  connect('ab'.repeat(20));
  mockFail = 'get';
  await open();
  expect(box.textContent).toContain('Could not load your widgets.');
  expect(box.textContent).not.toContain('No widget is connected.');
  mockFail = null;
  await press('Try again');
  expect(box.querySelectorAll('ul li')).toHaveLength(1);
});

test('one of several can be disconnected, in the order the rules need, and no key is ever shown', async () => {
  const [old, recent] = ['ab'.repeat(20), 'cd'.repeat(20)];
  connect(old, '2026-01-01T09:05:00');
  connect(recent, '2026-12-29T14:30:00');
  await open();
  const rows = [...box.querySelectorAll('ul li')];
  expect(rows[0].textContent).toContain('29 Dec 2026Connected at 2:30 PM');
  expect(rows[1].textContent).toContain('1 Jan 2026Connected at 9:05 AM');
  await act(async () => rows[1].querySelector('button').click());
  await press('Yes, disconnect');
  expect(mockRemoved).toEqual([`widgets/${old}`, `widgetOwners/${old}`, `users/u1/widgetTokens/${old}`]);
  expect(mockDb[`widgetOwners/${recent}`]).toBe('u1');
  expect(box.querySelectorAll('ul li')).toHaveLength(1);
  expect(box.textContent).toContain('29 Dec 2026');
  expect(document.documentElement.outerHTML).not.toMatch(/(ab|cd){20}/);
});

test('a widget without a usable date is still listed', async () => {
  connect('ab'.repeat(20), true);
  await open();
  expect(box.querySelector('ul li').textContent).toContain('Date not known');
});

test('a network error while asking for the owner is not taken for a finished disconnect', async () => {
  connect('ab'.repeat(20));
  await open();
  mockFail = 'owner';
  await press('Disconnect');
  await press('Yes, disconnect');
  expect(box.textContent).toContain('Could not disconnect.');
  expect(mockRemoved).toHaveLength(0);
});

test('a widget whose owner record is gone leaves the list', async () => {
  connect('ab'.repeat(20));
  await open();
  mockFail = 'denied';
  await press('Disconnect');
  await press('Yes, disconnect');
  expect(mockRemoved).toEqual([`users/u1/widgetTokens/${'ab'.repeat(20)}`]);
  expect(box.textContent).toContain('Disconnected.');
});

test('no answer at all ends in an error, not in endless waiting', async () => {
  mockFail = 'silent';
  const real = window.setTimeout;
  jest.spyOn(window, 'setTimeout').mockImplementation((work, ms) => real(work, ms > 5000 ? 1 : ms)); // the time limit
  await open();
  expect(box.textContent).toContain('Could not load your widgets.');
});

test('a widget connected meanwhile shows up on return', async () => {
  await open();
  expect(box.textContent).toContain('No widget is connected.');
  connect('ab'.repeat(20));
  await act(async () => { window.dispatchEvent(new Event('focus')); await new Promise((r) => setTimeout(r, 250)); });
  expect(box.querySelectorAll('ul li')).toHaveLength(1);
});

test('it shows the version offered, and nothing when that is not known', async () => {
  mockUrl = URL;
  answerVersion('{"versionCode":2,"versionName":"1.1"}');
  await open();
  expect(global.fetch.mock.calls[0][0]).toBe('/download/version.json');
  expect(box.textContent).toContain('Version 1.1');
  expect(box.textContent).toContain('nothing is waiting to be sent');
  await act(async () => root.unmount()); box.remove();
  for (const bad of ['<!doctype html>', 'null', '{"versionName":{"a":1}}']) {
    answerVersion(bad);
    await open();
    expect(box.textContent).not.toMatch(/Version /);
    expect(button('Download the Android app')).toBeDefined();
    if (bad !== '{"versionName":{"a":1}}') { await act(async () => root.unmount()); box.remove(); }
  }
});
