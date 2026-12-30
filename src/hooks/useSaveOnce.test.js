import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import useSaveOnce from './useSaveOnce';

jest.mock('../firebase/config', () => ({ auth: {}, realtimeDb: {} }));

global.IS_REACT_ACT_ENVIRONMENT = true;

const hook = (onLateError, seconds) => {
  let save;
  const Form = () => { save = useSaveOnce(onLateError, seconds); return null; };
  act(() => createRoot(document.createElement('div')).render(<Form />));
  return save;
};

test('a second tap does not save twice, and a later save works', async () => {
  const save = hook();
  let finish;
  const work = jest.fn(() => new Promise((resolve) => { finish = resolve; }));
  const first = save(work);
  expect(await save(work)).toBe('busy');
  finish();
  expect(await first).toBe('saved');
  expect(work).toHaveBeenCalledTimes(1);
  expect(await save(() => Promise.resolve())).toBe('saved');
});

test('a refusal throws, and the form can be sent again', async () => {
  const save = hook();
  await expect(save(() => Promise.reject(new Error('no')))).rejects.toThrow('no');
  expect(await save(() => Promise.resolve())).toBe('saved');
});

test('without an answer it stops waiting, and tells of a failure that comes later', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const onLateError = jest.fn();
  const save = hook(onLateError, 0.01);
  let fail;
  expect(await save(() => new Promise((_, reject) => { fail = reject; }))).toBe('waiting');
  expect(onLateError).not.toHaveBeenCalled();
  fail(new Error('refused'));
  await Promise.resolve();
  await Promise.resolve();
  expect(onLateError).toHaveBeenCalledTimes(1);
  log.mockRestore();
});
