const { test, expect, shown, signIn } = require('./helpers');
const { newAccount, fill, stored, change, removeAccount } = require('./data');

const total = (page) => page.getByText('Total Expense').locator('xpath=../..').getByText(/^(₹|–)/);

/** Signed in, with this month on the phone. */
const usedBefore = async (page) => {
  const account = await newAccount();
  await fill(account.uid);
  await signIn(page, account);
  await expect(total(page)).toHaveText(/₹[1-9]/);
  await page.waitForTimeout(1000);
  return { ...account, expense: await total(page).innerText() };
};

const silence = async (page, { google = true } = {}) => {
  if (google) await page.route(/identitytoolkit|securetoken/, () => {}); // never answered
  await page.routeWebSocket(/127\.0\.0\.1:9000/, () => {}); // opens and stays silent
  await page.route(/127\.0\.0\.1:9000/, () => {});
};

/** Every total that the screen shows from the very start. */
const watchTotals = (page) => page.addInitScript(() => {
  window.totals = [];
  const look = () => {
    const text = document.body?.innerText || '';
    const found = /TOTAL EXPENSE\s+(\S+)/i.exec(text)?.[1];
    if (found && window.totals[window.totals.length - 1] !== found) window.totals.push(found);
    if (/Nothing in \w+ yet/.test(text)) window.totals.push('empty month');
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
});

test('Home shows the last seen month without waiting for Google or the database', async ({ page }) => {
  const { expense } = await usedBefore(page);
  await silence(page);
  await watchTotals(page);
  await page.goto('/');
  await expect(total(page)).toHaveText(expense, { timeout: 3500 });
  expect(await page.evaluate(() => window.totals)).toEqual([expense]);
});

test('what changed elsewhere takes the place of the last seen month in one step', async ({ page }) => {
  const { uid, expense } = await usedBefore(page);
  await page.goto('about:blank');
  const [month, records] = Object.entries(await stored(uid, 'transactions')).find(([, list]) => list.e0);
  await change(uid, `transactions/${month}/e0/amount`, records.e0.amount + 1000);
  const next = `₹${(Number(expense.replace(/\D/g, '')) + 1000).toLocaleString('en-IN')}`;
  await watchTotals(page);
  await page.goto('/');
  await expect(total(page)).toHaveText(next);
  expect(await page.evaluate(() => window.totals)).toEqual([expense, next]);
});

test('a month that this phone does not know yet is not shown as zero', async ({ page }) => {
  await usedBefore(page);
  await silence(page);
  await page.goto('/');
  await page.getByRole('button', { name: /choose a month/ }).click();
  // Two months back: Home gets the month before ready by itself.
  await page.getByRole('button', { name: '←' }).click();
  await page.getByRole('button', { name: '←' }).click();
  await expect(total(page)).toHaveText('–');
  await expect(page.getByText(/Nothing in \w+ yet/)).toHaveCount(0);
});

test('a broken copy gives a normal start', async ({ page }) => {
  const { expense } = await usedBefore(page);
  for (const text of ['{"value":', '"text"', '{"value":{"a":null,"b":7,"c":{"date":5,"amount":{}}}}']) {
    await page.evaluate((broken) => Object.keys(localStorage)
      .filter((name) => name.startsWith('savedCopy:')).forEach((name) => localStorage.setItem(name, broken)), text);
    await page.goto('/');
    await expect(total(page)).toHaveText(expense);
    await shown(page);
  }
});

test('an account that was removed is logged out soon after the start, with its copy', async ({ page }) => {
  const { uid } = await usedBefore(page);
  await page.goto('about:blank');
  await removeAccount(uid);
  await page.goto('/');
  await expect(page).toHaveURL('/login');
  expect(await page.evaluate(() => Object.keys(localStorage).filter((name) => name.startsWith('savedCopy:')))).toEqual([]);
});

test('another account on the same phone never sees the month of the one before', async ({ page }) => {
  const { expense } = await usedBefore(page);
  await page.goto('/profile');
  await page.getByRole('button', { name: /log ?out/i }).click();
  await expect(page).toHaveURL('/login');
  await watchTotals(page);
  await signIn(page, await newAccount());
  await expect(total(page)).toHaveText('₹0');
  expect(await page.evaluate(() => window.totals)).not.toContain(expense);
});
