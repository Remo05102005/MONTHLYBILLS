const { addMonths, format, setHours, startOfMonth, subDays } = require('date-fns');
const { test, expect, signIn } = require('./helpers');
const { newAccount, stored } = require('./data');

// The day of an entry: after midnight in an app that stayed open, and on another day that is chosen.

const open = async (page) => {
  await page.locator('.MuiFab-root').filter({ has: page.getByTestId('AddIcon') }).click();
  return page.getByRole('dialog').first();
};
const fill = async (form, amount) => {
  await form.getByLabel('Amount', { exact: true }).fill(String(amount));
  await form.getByRole('button', { name: 'Vegetables' }).click();
};
const save = (form) => form.getByRole('button', { name: /^(Save|Update)/ }).click();
const comeBack = (page) => page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
const monthName = (page, date) => expect(page.getByRole('button', { name: `${format(date, 'MMM yyyy').toUpperCase()}, choose a month` })).toBeVisible();

// The evening of the last day of a month, and the morning after it.
const morning = setHours(startOfMonth(new Date()), 9);
const evening = setHours(subDays(morning, 1), 22);

test('an app that stayed open over the end of the month shows the new month and writes on the new day', async ({ page }) => {
  await page.clock.install({ time: evening });
  const user = await newAccount();
  await signIn(page, user);
  await monthName(page, evening);

  // The form is open at midnight: what was typed stays.
  let form = await open(page);
  await fill(form, 40);
  await page.clock.setSystemTime(morning);
  await comeBack(page);
  await page.clock.runFor(1000);
  await expect(form.getByLabel('Amount', { exact: true })).toHaveValue('40');
  await save(form);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await monthName(page, morning);

  form = await open(page);
  await expect(form.getByText(`Today, ${format(morning, 'd MMM')}`)).toBeVisible();
  await fill(form, 55);
  await save(form);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(async () => Object.values(await stored(user.uid, `transactions/${format(morning, 'MM_yyyy')}`) || {}).map((t) => t.amount)).toEqual([55]);
  await expect.poll(async () => Object.values(await stored(user.uid, `transactions/${format(evening, 'MM_yyyy')}`) || {}).map((t) => t.amount)).toEqual([40]);
});

test('another day is chosen in the calendar, also in another month, and the message says so', async ({ page }) => {
  const user = await newAccount();
  await signIn(page, user);
  const before = addMonths(startOfMonth(new Date()), -1);
  const day = new Date(before.getFullYear(), before.getMonth(), 15);

  const form = await open(page);
  await fill(form, 70);
  await form.getByRole('button', { name: 'Change date' }).click();
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(page.getByRole('gridcell', { name: '15', exact: true })).toHaveCount(1); // the month before has slid away
  await page.getByRole('gridcell', { name: '15', exact: true }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(form.getByText(format(day, 'EEE, d MMM yyyy'))).toBeVisible();
  await save(form);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // This month stays on the screen, so the message says where the entry went.
  await expect(page.getByText(`Transaction saved on ${format(day, 'd MMM yyyy')}.`)).toBeVisible();

  await page.getByRole('button', { name: /choose a month/ }).click();
  await page.getByRole('button', { name: '←' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await monthName(page, new Date());
  await page.getByRole('button', { name: 'Month before' }).click();
  await monthName(page, day);
  await expect(page.getByText(format(day, 'dd MMM yyyy'), { exact: true })).toBeVisible();
});

test('the date of a saved entry is changed to another month, and it is there once', async ({ page }) => {
  const user = await newAccount();
  await signIn(page, user);
  const today = new Date();
  const form = await open(page);
  await fill(form, 80);
  await save(form);
  await page.getByRole('button', { name: 'Edit transaction' }).click();
  await form.getByRole('button', { name: 'Change date' }).click();
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(page.getByRole('gridcell', { name: '10', exact: true })).toHaveCount(1);
  await page.getByRole('gridcell', { name: '10', exact: true }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await save(form);
  await expect(page.getByRole('button', { name: 'Edit transaction' })).toHaveCount(0);
  await expect.poll(() => stored(user.uid, `transactions/${format(today, 'MM_yyyy')}`)).toBeNull();
  const before = addMonths(startOfMonth(today), -1);
  const moved = Object.values(await stored(user.uid, `transactions/${format(before, 'MM_yyyy')}`));
  expect(moved).toMatchObject([{ amount: 80 }]);
  expect(format(new Date(moved[0].date), 'd')).toBe('10');
});
