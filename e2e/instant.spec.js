const { format } = require('date-fns');
const { test, expect, signIn } = require('./helpers');
const { newAccount, stored, change } = require('./data');

// A change shows as soon as it is safe on the phone. Nobody waits for the database.

const values = (list) => Object.values(list || {});
const thisMonth = format(new Date(), 'MM_yyyy');
const homeTotal = (page) => page.getByText('Total Expense').locator('xpath=../..').getByText(/^(₹|–)/);
const row = (page, note) => page.locator('.row').filter({ hasText: note });
const form = (page) => page.getByRole('dialog');
const openForm = (page) => page.locator('.MuiFab-root').filter({ has: page.getByTestId('AddIcon') }).click();
const nothingWaits = (page) => expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((name) => name.startsWith('waiting'))), { timeout: 30000 }).toEqual([]);

const add = async (page, amount, note) => {
  await openForm(page);
  await form(page).getByLabel('Amount', { exact: true }).fill(String(amount));
  await form(page).getByRole('button', { name: 'Vegetables' }).click();
  await form(page).getByLabel('Note', { exact: true }).fill(note);
  await form(page).getByRole('button', { name: /^Save/ }).click();
};

/** The way to the database, which a test can make slow or have refuse every change. */
const road = async (page) => {
  const state = { delay: 0, refuse: false };
  await page.routeWebSocket(/127\.0\.0\.1:9000/, (app) => {
    const database = app.connectToServer();
    app.onMessage((text) => {
      const isChange = /^\{"t":"d","d":\{"r":(\d+),"a":"[pm]"/.exec(text);
      if (state.refuse && isChange) {
        setTimeout(() => app.send(JSON.stringify({ t: 'd', d: { r: Number(isChange[1]), b: { s: 'permission_denied', d: 'Permission denied' } } })), state.delay);
      } else setTimeout(() => database.send(text), state.delay);
    });
    database.onMessage((text) => setTimeout(() => app.send(text), state.delay));
  });
  return state;
};

test('on slow internet an expense is added, deleted and put back without waiting', async ({ page }) => {
  const way = await road(page);
  const { uid } = await newAccountAtHome(page);
  way.delay = 2500; // 5 seconds for a question and its answer
  const quick = { timeout: 2400 };

  await add(page, 300, 'slow one');
  await expect(form(page)).toBeHidden(quick);
  await expect(row(page, 'slow one')).toHaveCount(1, quick);
  await expect(homeTotal(page)).toHaveText('₹300', quick);
  // A second one, while the first is still on its way
  await add(page, 50, 'next one');
  await expect(homeTotal(page)).toHaveText('₹350', quick);
  expect(await stored(uid, 'transactions')).toBeNull();
  await expect(page.getByText('Transaction added successfully!')).toBeVisible();
  await nothingWaits(page);
  await expect(homeTotal(page)).toHaveText('₹350');

  await row(page, 'slow one').getByRole('button', { name: 'Delete transaction' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(row(page, 'slow one')).toHaveCount(0, quick);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row(page, 'slow one')).toHaveCount(1, quick);
  await expect(homeTotal(page)).toHaveText('₹350', quick);
  await nothingWaits(page);
  await expect(page.getByText('The transaction is back.')).toBeVisible();
  await expect.poll(async () => values(await stored(uid, `transactions/${thisMonth}`)).map((t) => t.amount).sort()).toEqual([300, 50]);
  await expect.poll(() => stored(uid, 'trash')).toBeNull();
  await expect(homeTotal(page)).toHaveText('₹350');
});

test('an expense that the database refuses goes away, and the form comes back with what was typed', async ({ page }) => {
  const way = await road(page);
  const { uid } = await newAccountAtHome(page);
  Object.assign(way, { refuse: true, delay: 700 });
  await add(page, 640, 'refused one');
  await expect(row(page, 'refused one')).toHaveCount(1);
  await expect(page.getByText('The transaction was not saved. Please add it again.')).toBeVisible();
  await expect(form(page).getByLabel('Amount', { exact: true })).toHaveValue('640');
  await expect(form(page).getByLabel('Note', { exact: true })).toHaveValue('refused one');
  await expect(row(page, 'refused one')).toHaveCount(0);
  expect(await stored(uid, 'transactions')).toBeNull();

  way.refuse = false;
  await form(page).getByRole('button', { name: /^Save/ }).click();
  await expect(form(page)).toBeHidden();
  await nothingWaits(page);
  expect(values(await stored(uid, `transactions/${thisMonth}`))).toMatchObject([{ amount: 640, description: 'refused one' }]);
  await expect(row(page, 'refused one')).toHaveCount(1);
});

test('own subcategories show at once, and a digit typed as the form opens is kept', async ({ page }) => {
  const way = await road(page);
  const account = await newAccount();
  await change(account.uid, 'customSubcategories/Milk', { buffalo: { name: 'Buffalo', createdAt: '2026-01-01T00:00:00.000Z' } });
  await signIn(page, account);
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((name) => name.endsWith('customSubcategories/Milk'))), { timeout: 20000 }).toBe(true);
  way.delay = 2500;
  await openForm(page);
  await form(page).getByRole('button', { name: 'Milk' }).click();
  await expect(form(page).getByRole('button', { name: 'Buffalo' })).toBeVisible({ timeout: 2000 });
  await form(page).getByRole('button', { name: 'Close' }).click();
  await form(page).getByRole('button', { name: 'Discard' }).click();
  await expect(form(page)).toHaveCount(0);

  // Typed in the very moment in which the field is there, faster than any hand.
  for (let i = 0; i < 5; i += 1) {
    await page.evaluate(() => {
      const watch = new MutationObserver(() => {
        const field = document.querySelector('[role=dialog] input[aria-label="Amount"], [role=dialog] input');
        if (!field) return;
        watch.disconnect();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, '7');
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
      watch.observe(document.body, { childList: true, subtree: true });
    });
    await openForm(page);
    await page.waitForTimeout(500);
    await expect(form(page).getByLabel('Amount', { exact: true })).toHaveValue('7');
    await form(page).getByRole('button', { name: 'Close' }).click();
    await form(page).getByRole('button', { name: 'Discard' }).click();
    await expect(form(page)).toHaveCount(0);
  }
});

async function newAccountAtHome(page) {
  const account = await newAccount();
  await signIn(page, account);
  await expect(homeTotal(page)).toHaveText('₹0');
  return account;
}
