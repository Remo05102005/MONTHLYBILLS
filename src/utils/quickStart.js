const ACCOUNT_CHECK = /\/(identitytoolkit|securetoken)\.googleapis\.com\//;
const LATER = 2000;

/**
 * At every start Firebase asks Google whether the account is still there, and shows nothing until it has an answer.
 * Here that question gets "no internet" at once, so Firebase starts with the account that is on the phone, exactly as
 * it does without internet. The database checks the account for itself, and checkAccount asks Google afterwards.
 * Returns what ends this: from then on every question goes out.
 */
export const skipAccountCheck = (scope = window) => {
  const original = scope.fetch;
  if (!original) return () => {};
  const skipping = (input, options) => (
    ACCOUNT_CHECK.test(typeof input === 'string' ? input : input?.url)
      ? Promise.reject(new TypeError('Asked after the start'))
      : original.call(scope, input, options)
  );
  scope.fetch = skipping;
  return () => { if (scope.fetch === skipping) scope.fetch = original; };
};

/**
 * Asks Google what skipAccountCheck left out. Firebase logs an account out that was removed, switched off or got
 * another password elsewhere. Without an answer the account stays, as it does without internet.
 */
export const checkAccount = async (auth) => {
  const user = auth.currentUser;
  if (!user) return;
  await new Promise((resolve) => setTimeout(resolve, LATER)); // the first screen goes first
  if (auth.currentUser !== user) return;
  try {
    await user.reload();
  } catch (error) {
    // The one refusal that Firebase does not act on by itself.
    if (error.code === 'auth/invalid-user-token' && auth.currentUser === user) await auth.signOut();
  }
};
