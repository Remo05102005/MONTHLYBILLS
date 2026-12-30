import React from 'react';
import { createRoot } from 'react-dom/client';
import { act, Simulate } from 'react-dom/test-utils';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

const mockAuth = {};
jest.mock('../../contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../../firebase/widget', () => ({ isWidgetToken: () => false }));

const Login = require('./Login').default;
const Signup = require('./Signup').default;
const ForgotPassword = require('./ForgotPassword').default;
const PrivateRoute = require('./PrivateRoute').default;

const failure = (code) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });
const Here = () => { const { pathname, search } = useLocation(); return <p>{`At ${pathname}${search}`}</p>; };
let box;
let root;

const open = async (path) => {
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  await act(async () => root.render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="*" element={<PrivateRoute><Here /></PrivateRoute>} />
      </Routes>
    </MemoryRouter>
  ));
};
const type = (id, value) => act(async () => { const field = box.querySelector(`#${id}`); field.value = value; Simulate.change(field); });
const submit = () => act(async () => { Simulate.submit(box.querySelector('form')); });
const follow = (word) => act(async () => [...box.querySelectorAll('a')].find((a) => a.textContent.includes(word)).click());

beforeAll(() => { global.IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => {
  mockAuth.currentUser = null;
  const enter = jest.fn(async () => { mockAuth.currentUser = { uid: 'u1' }; });
  Object.assign(mockAuth, { login: enter, signup: enter, resetPassword: jest.fn(async () => {}) });
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

test('signing in ignores spaces around the email and opens the page that was asked for', async () => {
  await open('/plan?month=1');
  await type('email', ' me@example.com ');
  await type('password', ' secret ');
  await submit();
  expect(mockAuth.login).toHaveBeenCalledWith('me@example.com', ' secret ');
  expect(box.textContent).toBe('At /plan?month=1');
});

test('someone who is signed in does not see the sign-in pages', async () => {
  mockAuth.currentUser = { uid: 'u1' };
  await open('/login');
  expect(box.textContent).toBe('At /');
});

test('errors are in plain words, and the form can be used again', async () => {
  mockAuth.login.mockRejectedValueOnce(failure('auth/invalid-credential'));
  await open('/login');
  await submit();
  expect(box.textContent).toContain('The email or password is not right');
  expect(box.querySelector('button[type=submit]').disabled).toBe(false);
  mockAuth.signup.mockRejectedValueOnce(failure('auth/email-already-in-use'));
  await follow('Create an account');
  await submit();
  expect(box.textContent).toContain('This email already has an account');
  mockAuth.signup.mockRejectedValueOnce(failure('auth/some-new-problem'));
  await submit();
  expect(box.textContent).toContain('Could not create the account');
  expect(box.textContent).not.toContain('Firebase');
});

test('the email and the wanted page go along to the other pages and back', async () => {
  await open('/plan');
  await type('email', 'me@example.com');
  await follow('Forgot password');
  expect(box.querySelector('#email').value).toBe('me@example.com');
  await submit();
  expect(mockAuth.resetPassword).toHaveBeenCalledWith('me@example.com');
  expect(box.textContent).toContain('If me@example.com has an account');
  await follow('Back to sign in');
  await follow('Create an account');
  expect(box.querySelector('#email').value).toBe('me@example.com');
  await submit();
  expect(box.textContent).toBe('At /plan');
});
