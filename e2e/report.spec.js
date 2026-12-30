const { test, expect, shown, signIn } = require('./helpers');
const { newAccount, fill, stored, change } = require('./data');
const { format, subMonths } = require('date-fns');

const amount = (page, name) => page.getByText(name, { exact: true }).locator('xpath=..').getByText(/^₹/).first();
const spent = (page) => amount(page, /^Spent( so far)?$/);
const homeTotal = (page) => page.getByText('Total Expense').locator('xpath=../..').getByText(/^(₹|–)/);
const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const pathOf = (date) => format(date, 'MM_yyyy');
const spentIn = async (uid, date) => Object.values((await stored(uid, `transactions/${pathOf(date)}`)) || {})
  .filter((t) => t.type !== 'income').reduce((sum, t) => sum + t.amount, 0);

const silence = async (page) => {
  await page.route(/identitytoolkit|securetoken/, () => {}); // never answered
  await page.routeWebSocket(/127\.0\.0\.1:9000/, () => {}); // opens and stays silent
  await page.route(/127\.0\.0\.1:9000/, () => {});
};

/** Signed in, and Home was open long enough to get the report ready. The report itself was never opened. */
const homeWasOpen = async (page) => {
  const account = await newAccount();
  await fill(account.uid);
  await signIn(page, account);
  await expect(homeTotal(page)).toHaveText(/₹[1-9]/);
  const before = `savedCopy:${account.uid}:transactions/${pathOf(subMonths(new Date(), 1))}`;
  await expect.poll(() => page.evaluate((name) => !!localStorage.getItem(name), before)).toBe(true);
  return { ...account, expense: await homeTotal(page).innerText() };
};

/** Every amount spent that the screen shows from the very start. */
const watchSpent = (page) => page.addInitScript(() => {
  window.seen = [];
  const look = () => {
    const found = /Spent(?: so far)?\n+(₹\S+)/.exec(document.body?.innerText || '')?.[1];
    if (found && window.seen[window.seen.length - 1] !== found) window.seen.push(found);
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
});

test('the report opens at once with the total of Home, also when nothing answers', async ({ page }) => {
  const { expense } = await homeWasOpen(page);
  await silence(page);
  await page.goto('/report');
  await expect(spent(page)).toHaveText(expense, { timeout: 3500 });
  await expect(page.getByText(/^Nothing in \w+ to compare with$/)).toHaveCount(0);
  await expect(page.getByText('No internet. This is what this phone saw last.')).toBeVisible();
});

test('a change made elsewhere, in this month or the one before, comes in one step', async ({ page }) => {
  const { uid, expense } = await homeWasOpen(page);
  await page.goto('about:blank');
  const now = new Date();
  // As the widget does
  await change(uid, `transactions/${pathOf(now)}/w1`, { type: 'expense', category: 'Milk', amount: 1000, date: now.toISOString() });
  const before = subMonths(now, 1);
  const first = new Date(before.getFullYear(), before.getMonth(), 1, 12);
  await change(uid, `transactions/${pathOf(before)}/w2`, { type: 'expense', category: 'Boat', amount: 9000000, date: first.toISOString() });
  const next = rupees(await spentIn(uid, now));
  await watchSpent(page);
  await page.goto('/report');
  await expect(spent(page)).toHaveText(next);
  await expect(page.getByText(/Not (yet )?this month: Boat/)).toBeVisible();
  expect(await page.evaluate(() => window.seen)).toEqual([expense, next]);
  await page.goto('/');
  await expect(homeTotal(page)).toHaveText(next);
});

test('the PDF can be made again without internet, and says so', async ({ page }) => {
  const { uid, expense } = await homeWasOpen(page);
  const pdf = page.getByRole('dialog').locator('canvas').first();
  const make = page.getByRole('button', { name: 'Share or save as PDF' });
  const note = page.getByText('No internet. This PDF is made from what this phone saw last.');
  await page.goto('/report');
  await make.click();
  await expect(pdf).toBeVisible();
  await expect(note).toHaveCount(0);
  // The whole year is on the phone now, and Home's month is still there.
  const months = await page.evaluate((id) => Object.keys(localStorage).filter((n) => n.startsWith(`savedCopy:${id}:transactions/`)).length, uid);
  expect(months).toBe(12);

  await silence(page);
  await page.goto('/report');
  await expect(spent(page)).toHaveText(expense);
  await make.click();
  await expect(pdf).toBeVisible({ timeout: 20000 });
  await expect(note).toBeVisible();
});

test('a month that is not on the phone gives no report with holes, and a late answer is still used', async ({ page }) => {
  const { uid } = await homeWasOpen(page);
  const old = subMonths(new Date(), 5);
  await page.context().setOffline(true);
  await page.getByRole('button', { name: /report/i }).click();
  for (let i = 0; i < 5; i += 1) await page.getByRole('button', { name: 'Month before' }).click();
  await expect(page.getByText('Could not load the report. Check your internet.')).toBeVisible();
  await expect(page.getByText(/^Spent/)).toHaveCount(0);
  await page.context().setOffline(false);
  await expect(spent(page)).toHaveText(rupees(await spentIn(uid, old)), { timeout: 60000 });
  await expect(page.getByText('Could not load the report. Check your internet.')).toHaveCount(0);
});

test('a broken copy gives a normal report', async ({ page }) => {
  const { expense } = await homeWasOpen(page);
  for (const text of ['{"value":', '"text"', '{"value":7}', '{"value":{"a":null,"b":7,"c":{"date":5,"amount":{}}}}']) {
    await page.evaluate((broken) => Object.keys(localStorage)
      .filter((name) => name.startsWith('savedCopy:')).forEach((name) => localStorage.setItem(name, broken)), text);
    await page.goto('/report');
    await expect(spent(page)).toHaveText(expense);
    await shown(page);
  }
});

test('the next account on the phone gets its own report', async ({ page }) => {
  const { expense } = await homeWasOpen(page);
  await page.goto('/profile');
  await page.getByRole('button', { name: /log ?out/i }).click();
  await expect(page).toHaveURL('/login');
  await signIn(page, await newAccount());
  await watchSpent(page);
  await page.goto('/report');
  await expect(page.getByText('Nothing recorded this month.')).toBeVisible();
  expect(await page.evaluate(() => window.seen)).not.toContain(expense);
});

test('the charts agree with the totals, a day shows its entries, and a month can be opened', async ({ page }) => {
  const { uid, expense } = await homeWasOpen(page);
  await page.goto('/report');
  await expect(spent(page)).toHaveText(expense);
  const now = new Date();
  const part = (name) => page.getByRole('region', { name });
  await expect(part(/^Compared with /).getByText(expense)).toBeVisible();

  const day = part('Day by day').getByRole('button', { disabled: false }).first();
  await day.click();
  await expect(day).toHaveAttribute('aria-expanded', 'true');
  await expect(part('Day by day').getByRole('listitem').first()).toBeVisible();

  // These months come after the rest of the report.
  const before = subMonths(now, 2);
  const bar = part('The last 6 months').getByRole('button', { name: new RegExp(`^${format(before, 'MMMM yyyy')}: spent`) });
  await expect(bar).toHaveAccessibleName(new RegExp(`spent ${rupees(await spentIn(uid, before))},`));
  await bar.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(format(before, 'MMMM yyyy'));
  await expect(spent(page)).toHaveText(rupees(await spentIn(uid, before)));
});
