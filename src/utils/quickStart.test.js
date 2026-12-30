import { checkAccount, skipAccountCheck } from './quickStart';

test('only the account check is skipped, and only until the start is over', async () => {
  const fetch = jest.fn(async () => 'answer');
  const scope = { fetch };
  const end = skipAccountCheck(scope);
  await expect(scope.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup')).rejects.toThrow(TypeError);
  await expect(scope.fetch({ url: 'https://securetoken.googleapis.com/v1/token' })).rejects.toThrow(TypeError);
  await expect(scope.fetch('/api/ai')).resolves.toBe('answer');
  expect(fetch).toHaveBeenCalledTimes(1);
  end();
  expect(scope.fetch).toBe(fetch);
});

describe('the check after the start', () => {
  const signedIn = (reload) => {
    const auth = { currentUser: { reload: jest.fn(reload) }, signOut: jest.fn(async () => { auth.currentUser = null; }) };
    return auth;
  };
  const refuse = (code) => async () => { throw Object.assign(new Error(code), { code }); };
  const run = async (auth, meanwhile = () => {}) => {
    jest.useFakeTimers();
    const work = checkAccount(auth);
    meanwhile();
    jest.runAllTimers();
    jest.useRealTimers();
    await work;
  };

  test('logs out an account that Google refuses', async () => {
    const auth = signedIn(refuse('auth/invalid-user-token'));
    await run(auth);
    expect(auth.signOut).toHaveBeenCalled();
  });

  test.each(['auth/network-request-failed', 'auth/too-many-requests', 'auth/internal-error'])('stays signed in after %s', async (code) => {
    const auth = signedIn(refuse(code));
    await run(auth);
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  test('leaves an account alone that logged in meanwhile', async () => {
    const auth = signedIn(refuse('auth/invalid-user-token'));
    const { reload } = auth.currentUser;
    await run(auth, () => { auth.currentUser = {}; });
    expect(reload).not.toHaveBeenCalled();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  test('has nothing to do when nobody is signed in', () => checkAccount({ currentUser: null }));
});
