const ACCOUNT_CHECK = /\/(identitytoolkit|securetoken)\.googleapis\.com\//;
const SECONDS = 4;

/**
 * At every start Firebase asks Google whether the account is still there, and shows nothing until it has an answer.
 * On weak internet that takes up to a minute. Here it gets a few seconds. After that Firebase starts with the account
 * that is on the phone, exactly as it does without internet. The database still checks the account for itself.
 * Returns what ends the limit: a login that somebody waits for may take its time.
 */
export const limitAccountCheck = (scope = window) => {
  const original = scope.fetch;
  if (!original) return () => {};
  const limited = (input, options) => {
    const work = original.call(scope, input, options);
    if (!ACCOUNT_CHECK.test(typeof input === 'string' ? input : input?.url)) return work;
    let timer;
    const limit = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new TypeError('No answer in time')), SECONDS * 1000);
    });
    return Promise.race([work, limit]).finally(() => clearTimeout(timer));
  };
  scope.fetch = limited;
  return () => { if (scope.fetch === limited) scope.fetch = original; };
};
