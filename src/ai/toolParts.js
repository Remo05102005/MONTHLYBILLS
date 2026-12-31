import { format } from 'date-fns';
import { isExpense, isIncome, isNote } from '../utils/monthReport';
import { withTimeLimit } from '../utils/withTimeLimit';

// What the tools in tools.js are built from: reading and writing safely, and checking what the model gives.

const MAX_AMOUNT = 100000000;

export const amountOf = (t) => Number(t.amount) || 0;
export const round = (n) => Math.round(n * 100) / 100;
export const total = (list) => round(list.reduce((sum, t) => sum + amountOf(t), 0));
export { isExpense, isIncome, isNote };
export const rupees = (n) => `₹${n.toLocaleString('en-IN')}`;
export const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
export const read = (work) => withTimeLimit(work).catch(() => { throw new Error('The records could not be loaded. The internet may be off.'); });
// Offline, Firebase keeps a change and sends it later, so "no answer" must not be told as "not saved".
export const write = (work) => withTimeLimit(work).catch((error) => {
  const uncertain = /in time/.test(error.message);
  throw Object.assign(new Error(uncertain
    ? 'No answer from the database. It may still be saved later. Do not try again: ask the person to check the list first.'
    : 'It was not saved.'), { uncertain });
});

export const toDay = (value, name) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  const day = match && new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (!day || day.getDate() !== Number(match[3]) || day.getFullYear() < 2000 || day.getFullYear() > 2100) {
    throw new Error(`${name} must be a real date written as YYYY-MM-DD`);
  }
  return day;
};

export const toAmount = (value) => {
  // A person who edits it may write 1,250.
  const amount = round(Number(String(value ?? '').replace(/[₹,\s]/g, '')));
  if (!(amount > 0) || amount > MAX_AMOUNT) throw new Error('amount must be a number above 0');
  return amount;
};

export const toText = (value, max) => String(value ?? '').trim().slice(0, max);

export const period = {
  start_date: { type: 'string', description: 'First day, YYYY-MM-DD' },
  end_date: { type: 'string', description: 'Last day, included, YYYY-MM-DD' },
};

// What the person sees of a reading step while the assistant works.
const dayText = (value, name) => format(toDay(value, name), 'd MMM yyyy');
export const daysOf = (args) => (args.start_date === args.end_date
  ? dayText(args.start_date, 'start_date')
  : `${dayText(args.start_date, 'start_date')} to ${dayText(args.end_date, 'end_date')}`);

/** Saves several things that the person confirmed together. If one fails, it says which ones, so that none is added twice. */
export const saveAll = async (changes) => {
  const results = await Promise.allSettled(changes.map((change) => change.save()));
  const failed = changes.filter((_, i) => results[i].status === 'rejected');
  if (!failed.length) return;
  const saved = changes.filter((_, i) => results[i].status === 'fulfilled');
  const uncertain = saved.length > 0 || results.some((r) => r.reason?.uncertain);
  const names = (list) => list.map((change) => change.done).join('; ');
  throw Object.assign(new Error([
    saved.length ? `Saved: ${names(saved)}.` : '',
    `No sure answer for: ${names(failed)}. Do not try again: ask the person to check the list first.`,
  ].filter(Boolean).join(' ')), { uncertain });
};
