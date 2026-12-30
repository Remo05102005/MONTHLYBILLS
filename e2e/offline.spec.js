const { test, expect, shown, signIn } = require('./helpers');
const { newAccount, fill, stored } = require('./data');

const values = (list) => Object.values(list || {});

/** Signed in, and everything that the app needs without internet is on the phone. */
const ready = async (page, withData) => {
  const account = await newAccount();
  if (withData) await fill(account.uid);
  await signIn(page, account);
  for (const address of ['/todo', '/weight', '/']) {
    await page.goto(address);
    await shown(page);
    await page.waitForTimeout(1000);
  }
  // The page itself and its files, then the parts that are loaded a few seconds later.
  await expect.poll(() => page.evaluate(async () => !!(await (await caches.open('app')).match('/'))), { timeout: 30000 }).toBe(true);
  await page.waitForTimeout(9000);
  return account;
};

/** Closes the app and opens it again. */
const reopen = async (page, address = '/') => {
  const next = await page.context().newPage();
  await page.close();
  await next.goto(address);
  await shown(next);
  return next;
};

const addExpense = async (page, amount) => {
  await page.locator('.MuiFab-root').filter({ has: page.getByTestId('AddIcon') }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Amount').fill(String(amount));
  await form.getByRole('button', { name: 'Vegetables' }).click();
  await form.getByRole('button', { name: /^Save/ }).click();
  await expect(form).toBeHidden();
};

test('what is saved without internet survives closing the app, and arrives once', async ({ page, context }) => {
  const { uid } = await ready(page);
  await context.setOffline(true);
  page = await reopen(page);
  await addExpense(page, 4321);
  await expect(page.getByText('Saved on this phone').first()).toBeVisible();
  await expect(page.getByText('4,321').first()).toBeVisible();

  page = await reopen(page, '/todo');
  await page.getByLabel('Add a task').fill('Pay the milkman');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Pay the milkman')).toBeVisible();

  page = await reopen(page, '/weight');
  await page.getByLabel("Today's weight (kg)").fill('74.6');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('74.6 kg')).toBeVisible();

  // Ticked by a visit that did not add it
  page = await reopen(page, '/todo');
  await page.getByLabel('Pay the milkman: done').click();
  page = await reopen(page);
  await expect(page.getByText('4,321').first()).toBeVisible();
  expect(await stored(uid, 'todos')).toBeNull();

  await context.setOffline(false);
  page = await reopen(page);
  await expect.poll(async () => values(await stored(uid, 'weights')).length, { timeout: 30000 }).toBe(1);
  expect(values(await stored(uid, 'todos'))).toMatchObject([{ title: 'Pay the milkman', completed: true }]);
  expect(values(await stored(uid, 'transactions')).flatMap(values)).toMatchObject([{ amount: 4321 }]);
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((name) => name.startsWith('waiting')))).toEqual([]);
});

test('an edit and a delete without internet arrive too', async ({ page, context }) => {
  const { uid } = await ready(page, true);
  await context.setOffline(true);
  page = await reopen(page, '/todo');
  await page.getByText('Open one').click();
  await page.getByLabel('Task', { exact: true }).fill('Changed one');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Changed one')).toBeVisible();
  await page.getByText('Late one').click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Late one')).toHaveCount(0);
  page = await reopen(page, '/todo');
  await expect(page.getByText('Changed one')).toBeVisible();
  await expect(page.getByText('Late one')).toHaveCount(0);

  await context.setOffline(false);
  page = await reopen(page, '/profile'); // sent from any page
  await expect.poll(async () => Object.keys(await stored(uid, 'todos')), { timeout: 30000 }).toEqual(['a', 'c']);
  expect(Object.values(await stored(uid, 'trash'))).toMatchObject([{ from: 'todos/b', data: { title: 'Late one' } }]); // can be put back
  expect((await stored(uid, 'todos')).a).toMatchObject({ title: 'Changed one', category: 'personal' });
});

test('the internet comes back while the app is open', async ({ page, context }) => {
  const { uid } = await ready(page);
  await context.setOffline(true);
  page = await reopen(page);
  await addExpense(page, 77);
  await context.setOffline(false);
  await expect.poll(async () => values(await stored(uid, 'transactions')).flatMap(values).length, { timeout: 60000 }).toBe(1);
  await page.waitForTimeout(3000);
  expect(values(await stored(uid, 'transactions')).flatMap(values)).toHaveLength(1);
});

test('nothing of an account stays on the phone after logging out', async ({ page }) => {
  await ready(page, true);
  const copies = () => page.evaluate(() => Object.keys(localStorage).filter((name) => name.startsWith('savedCopy:')).length);
  expect(await copies()).toBeGreaterThan(0);
  await page.goto('/profile');
  await page.getByRole('button', { name: /log ?out/i }).click();
  await expect(page).toHaveURL('/login');
  await expect.poll(copies).toBe(0);
});

test('when Google does not answer, the app still opens after a few seconds', async ({ page }) => {
  await signIn(page, await newAccount());
  await page.route(/identitytoolkit|securetoken/, () => {}); // never answered
  const start = Date.now();
  await page.goto('/todo');
  await expect(page.getByLabel('Add a task')).toBeVisible();
  expect(Date.now() - start).toBeLessThan(10000);
});
