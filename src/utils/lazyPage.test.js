import { loadOrReload } from './lazyPage';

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
