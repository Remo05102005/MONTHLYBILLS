import { billPaymentId, billReminders, billsOfMonth, budgetProgress, dueText, readPlan } from './monthPlan';

const today = new Date(2026, 1, 20, 12); // 20 Feb, a month of 28 days
const spend = (category, amount, more) => ({ id: `${category}${amount}`, type: 'expense', category, amount, date: today.toISOString(), ...more });

test('nothing or nonsense in the database gives an empty plan', () => {
  const empty = { total: 0, categories: {}, bills: [] };
  expect(readPlan(null)).toEqual(empty);
  expect(readPlan({ budgets: { total: 'x', categories: { Milk: -5, Unknown: 9 } }, bills: { a: null, b: 'x', c: { amount: 5 } } })).toEqual(empty);
});

test('income is not spending, and today counts as a day that is left', () => {
  const plan = readPlan({ budgets: { total: 1000, categories: { Milk: 100 } } });
  const { total, categories } = budgetProgress(plan, [spend('Milk', 90), spend('Eggs', '10'), spend('Salary', 5000, { type: 'income' })], today, today);
  expect(total).toMatchObject({ spent: 100, left: 900, daysLeft: 9, perDay: 100, state: 'fine' });
  expect(categories).toEqual([{ name: 'Milk', limit: 100, spent: 90, left: 10, percent: 90, state: 'close' }]);
  expect(budgetProgress(plan, [spend('Eggs', 1200)], today, today).total).toMatchObject({ left: -200, percent: 100, perDay: 0, state: 'over' });
  expect(budgetProgress(plan, [], new Date(2026, 0, 1), today).total.daysLeft).toBe(0);
});

test('a bill is paid by its own record or by an expense with its name, and day 31 fits a short month', () => {
  const plan = readPlan({ bills: { a: { name: 'Rent', amount: 9000, dueDay: 5 }, b: { name: 'Gas', amount: 900, dueDay: 31 }, c: { name: 'Fees', amount: 10, dueDay: 7 } } });
  const id = billPaymentId('c', today);
  expect(id).toBe('bill_c_02_2026');
  const [rent, fees, gas] = billsOfMonth(plan, [spend('Bills', 8500, { subCategory: 'rent' }), spend('Others', 12, { id })], today, today);
  expect(rent).toMatchObject({ paid: true, paidAmount: 8500, late: false });
  expect(fees).toMatchObject({ paid: true, paidAmount: 12 });
  expect(gas).toMatchObject({ paid: false, late: false });
  expect(gas.due.getDate()).toBe(28);
  expect(billsOfMonth(plan, [], today, today)[0].late).toBe(true);
});

test('late bills and bills due within three days are reminded of now, paid ones never', () => {
  const bill = (name, dueDay) => [name, { name, amount: 100, dueDay }];
  const plan = readPlan({ bills: Object.fromEntries([bill('Paid', 1), bill('Late', 19), bill('Today', 20), bill('Next', 21), bill('Soon', 23), bill('Later', 24)]) });
  const { now, later } = billReminders(billsOfMonth(plan, [spend('Bills', 100, { subCategory: 'Paid' })], today, today), today);
  expect(now.map((b) => `${b.name} ${dueText(b, today)}`)).toEqual(['Late was due 19 Feb', 'Today due today', 'Next due tomorrow', 'Soon due in 3 days']);
  expect(later.map((b) => `${b.name} ${dueText(b, today)}`)).toEqual(['Later due 24 Feb']);
});
