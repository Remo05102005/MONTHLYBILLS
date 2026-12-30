import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { ADMIN_UID } from '../constants/admin';

const mockUser = { uid: 'u1', email: 'me@example.com' };
const mockUpdate = jest.fn(async () => true);
let mockFail = false;
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: mockUser, logout: async () => {} }) }));
jest.mock('../firebase/config', () => ({ realtimeDb: { app: { options: { databaseURL: 'https://db.example' } } } }));
jest.mock('../utils/appErrors', () => ({ fetchErrors: async () => [] }));
jest.mock('../components/ManageSubcategories', () => () => null);
jest.mock('../firebase/database', () => ({
  getData: async (path) => {
    if (mockFail) throw new Error('offline');
    return { 'users/u1/displayName': 'Asha', 'users/u1/address': 'Pune', 'users/u1': { transactions: { old: 1 } } }[path] ?? null;
  },
  updateData: (...args) => mockUpdate(...args),
}));
const Profile = require('./Profile').default;

let root, box;
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const open = async (uid) => {
  mockUser.uid = uid;
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  await act(async () => root.render(<MemoryRouter><Profile /></MemoryRouter>));
  await settle();
};
beforeAll(() => { global.IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { mockUpdate.mockClear(); mockFail = false; jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { await act(async () => root.unmount()); box.remove(); jest.restoreAllMocks(); });
const button = (word) => [...box.querySelectorAll('button')].find((b) => b.textContent === word);

test('saving the profile never writes the expenses back', async () => {
  await open('u1');
  await act(async () => box.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await settle();
  const [path, data] = mockUpdate.mock.calls[0];
  expect(path).toBe('users/u1');
  expect(Object.keys(data).sort()).toEqual(['address', 'avatar', 'displayName', 'email', 'phoneNumber', 'telegramUserId', 'updatedAt']);
  expect(data).toMatchObject({ displayName: 'Asha', address: 'Pune', telegramUserId: null });
});

test('a profile that could not be loaded cannot be saved empty', async () => {
  mockFail = true;
  await open('u1');
  expect(button('Save Changes').disabled).toBe(true);
});

test('only the admin sees the backup, to share or download', async () => {
  await open('u1');
  expect(button('Share')).toBeUndefined();
  await act(async () => root.unmount()); box.remove();
  await open(ADMIN_UID);
  expect(button('Share')).toBeDefined();
  expect(button('Download')).toBeDefined();
  expect(box.textContent).not.toMatch(/telegram/i);
});
