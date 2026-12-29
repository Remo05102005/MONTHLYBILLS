import React, { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import lazyPage, { loadOrReload } from './lazyPage';

global.IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => sessionStorage.clear());

test('a page that loads at the second try needs no reload', async () => {
  const reload = jest.fn();
  let tries = 0;
  await expect(loadOrReload(async () => { tries += 1; if (tries === 1) throw new Error('gone'); return 'page'; }, reload)).resolves.toBe('page');
  expect(reload).not.toHaveBeenCalled();
});

test('files of an old version: one reload, and never a loop', async () => {
  const reload = jest.fn();
  const gone = async () => { throw new Error('gone'); };
  loadOrReload(gone, reload); // stays open: the page goes away
  await new Promise((r) => setTimeout(r, 900));
  expect(reload).toHaveBeenCalledTimes(1);
  await expect(loadOrReload(gone, reload)).rejects.toThrow('gone');
  expect(reload).toHaveBeenCalledTimes(1);
});

test('offline it does not reload, which would lose the page', async () => {
  const reload = jest.fn();
  const online = jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  await expect(loadOrReload(async () => { throw new Error('offline'); }, reload)).rejects.toThrow('offline');
  expect(reload).not.toHaveBeenCalled();
  online.mockRestore();
});

test('a page that was fetched before opens without a spinner', async () => {
  const load = jest.fn(async () => ({ default: ({ name }) => <p>page {name}</p> }));
  const show = (Page) => {
    const box = document.createElement('div');
    act(() => createRoot(box).render(<Suspense fallback="spinner"><Page name="one" /></Suspense>));
    return box;
  };
  const Late = lazyPage(load);
  const box = show(Late);
  expect(box.textContent).toBe('spinner');
  await act(async () => {});
  expect(box.textContent).toBe('page one');

  const Early = lazyPage(load);
  await Early.preload();
  expect(show(Early).textContent).toBe('page one');
});

test('fetching a page early never fails', async () => {
  await expect(lazyPage(async () => { throw new Error('offline'); }).preload()).resolves.toBeUndefined();
});
