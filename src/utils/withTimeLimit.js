/**
 * With no internet Firebase neither answers nor fails: it waits. This ends the waiting for the person.
 * The work itself may still finish later, so say "no answer", never "done".
 */
export const withTimeLimit = (work, seconds = 20) => {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('No answer from the database in time'), { timedOut: true })), seconds * 1000);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
};

/** The same, but without waiting long when the phone itself knows that it has no internet. */
export const withShortLimit = (work, seconds) => withTimeLimit(work, navigator.onLine === false ? 1 : seconds);
