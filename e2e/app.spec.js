const fs = require('fs');
const path = require('path');
const { test, expect, shown, signIn } = require('./helpers');
const { newAccount, fill } = require('./data');

// Every address in the app, read from the app itself, so that a new page is checked without a change here.
const source = fs.readFileSync(path.join(__dirname, '../src/App.js'), 'utf8');
const pages = [...source.matchAll(/<Route\s+path="(\/[^":*]*)"/g)].map((match) => match[1]);

const openAll = async (page) => {
  for (const address of pages) {
    await test.step(address, async () => {
      await page.goto(address);
      await shown(page);
      await page.mouse.wheel(0, 5000); // charts further down are drawn too
      await page.waitForTimeout(700); // a page can also crash just after its data arrives
      await shown(page);
    });
  }
};

test('the list of pages is found', () => {
  expect(pages).toEqual(expect.arrayContaining(['/', '/login', '/todo', '/weight', '/profile']));
});

test('sign up, then every page opens for a new person with no data', async ({ page }) => {
  await page.goto('/signup');
  await page.locator('#email').fill(`new-${Date.now()}@example.com`);
  await page.locator('#password').fill('secret-123');
  const again = page.locator('#confirmPassword');
  if (await again.isVisible()) await again.fill('secret-123');
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL('/');
  await openAll(page);
});

test('every page opens for a person with a lot of data', async ({ page }) => {
  const account = await newAccount();
  await fill(account.uid);
  await signIn(page, account);
  await openAll(page);
});

test('every page opens from the menu', async ({ page }) => {
  const account = await newAccount();
  await fill(account.uid);
  await signIn(page, account);
  const menu = page.getByRole('navigation', { name: 'Pages' });
  const names = await menu.getByRole('button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label') || [...b.childNodes].find((node) => node.nodeType === 3).data).filter((name) => !/entry/.test(name)));
  expect(names.length).toBeGreaterThan(3);
  for (const name of names) {
    await test.step(name, async () => {
      if (!(await menu.isVisible())) await page.goto('/'); // the assistant covers the whole screen
      await menu.getByRole('button').filter({ hasText: name }).click(); // to-do has its count in its name too
      await shown(page);
    });
  }
});

test('an added expense is still there after loading the app again', async ({ page }) => {
  await signIn(page, await newAccount());
  await page.locator('.MuiFab-root').filter({ has: page.getByTestId('AddIcon') }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Amount').fill('1234');
  await form.getByRole('button', { name: 'Vegetables' }).click();
  await form.getByRole('button', { name: /^Save/ }).click();
  await expect(form).toBeHidden();
  await page.reload();
  await expect(page.getByText('1,234').first()).toBeVisible();
});

test('an added to-do is still there after loading the app again', async ({ page }) => {
  await signIn(page, await newAccount());
  await page.goto('/todo');
  await page.getByLabel('Add a task').fill('Pay the milkman');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Pay the milkman')).toBeVisible();
  await page.waitForTimeout(1000); // the page shows a task before the database has it
  await page.reload();
  await expect(page.getByText('Pay the milkman')).toBeVisible();
});

test('an added weight is still there after loading the app again', async ({ page }) => {
  await signIn(page, await newAccount());
  await page.goto('/weight');
  await page.getByLabel("Today's weight (kg)").fill('74.6');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('74.6 kg')).toBeVisible();
  await page.waitForTimeout(1000); // the page shows a weight before the database has it
  await page.reload();
  await expect(page.getByText('74.6 kg')).toBeVisible();
});

test('an expense counts in the month, and its day opens as a PDF', async ({ page }) => {
  await signIn(page, await newAccount());
  await page.locator('.MuiFab-root').filter({ has: page.getByTestId('AddIcon') }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Amount').fill('1234');
  await form.getByRole('button', { name: 'Vegetables' }).click();
  await form.getByRole('button', { name: /^Save/ }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('region', { name: 'This month' }).getByText('-₹1,234', { exact: true })).toBeVisible(); // what is left of the month
  await expect(page.getByText(/^1 active day,/)).toBeVisible();

  await page.locator('.dayHead').click();
  await page.getByRole('dialog').getByRole('button', { name: /share/i }).last().click();
  await expect(page.getByText(/^Day Summary - /).first()).toBeVisible();
  await expect(page.getByRole('dialog').last().locator('canvas, iframe, img').first()).toBeVisible();
});

test('a deleted expense can be put back', async ({ page }) => {
  const account = await newAccount();
  await signIn(page, account);
  await page.locator('.MuiFab-root').filter({ has: page.getByTestId('AddIcon') }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Amount').fill('1234');
  await form.getByRole('button', { name: 'Vegetables' }).click();
  await form.getByRole('button', { name: /^Save/ }).click();
  await expect(form).toBeHidden();
  await page.reload();
  await page.getByText('1,234').first().waitFor();
  await page.getByRole('button', { name: /delete/i }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('The transaction is back.')).toBeVisible();
  await page.reload();
  await page.getByText('1,234').first().waitFor();

  await page.getByRole('button', { name: /delete/i }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Transaction deleted successfully!')).toBeVisible();

  await page.goto('/profile');
  await page.getByRole('button', { name: 'Recently Deleted' }).click();
  await expect(page.getByText('₹1,234 · Vegetables')).toBeVisible();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText('₹1,234 · Vegetables')).toHaveCount(0);
  await page.goto('/');
  await expect(page.getByText('1,234').first()).toBeVisible();
});

test('the reports are made and shown', async ({ page }) => {
  const account = await newAccount();
  await fill(account.uid);
  await signIn(page, account);
  const pdf = page.getByRole('dialog').locator('canvas').first();

  await page.goto('/report');
  await page.getByRole('button', { name: 'Share or save as PDF' }).click();
  await expect(pdf).toBeVisible();

  await page.goto('/weight');
  await page.getByRole('tab', { name: 'Progress' }).click();
  await page.getByRole('button', { name: 'Share', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'PDF report' }).click();
  await expect(pdf).toBeVisible();
});

test('the parts of the start load together, and a lost one is asked for again', async ({ page }) => {
  let lost = 0;
  await page.route(/\.chunk\.js/, (route) => (lost++ < 2 ? route.abort() : route.continue()));
  await page.goto('/login');
  await expect(page.locator('#email')).toBeVisible();
  expect(lost).toBeGreaterThan(2);
  // Written by scripts/preload-start.js
  expect(await page.locator('link[rel=preload][as=script]').count()).toBeGreaterThan(0);
});

test('without internet at the start, the app says so and can try again', async ({ page }) => {
  await page.route(/\.chunk\.js/, (route) => route.abort());
  await page.goto('/login');
  const again = page.getByRole('button', { name: 'Load again' });
  await expect(again).toBeVisible();
  await page.unroute(/\.chunk\.js/);
  await again.click();
  await expect(page.locator('#email')).toBeVisible();
});

test('book mode shows one day on each page, and an entry can be written on it', async ({ page }) => {
  const account = await newAccount();
  await fill(account.uid);
  await signIn(page, account);
  await page.goto('/profile');
  await page.getByRole('checkbox', { name: 'Book mode' }).click();
  await expect(page).toHaveURL('/');
  const book = page.getByRole('region', { name: 'Katha book' });
  const leaf = (day) => book.getByRole('paragraph').filter({ hasText: `Page ${day} of ` }); // not on the one that is turning
  const today = new Date().getDate();
  await expect(leaf(today)).toBeVisible();
  // The day before, which is in the month before on the first
  const before = new Date(new Date().setDate(today - 1)).getDate();
  await book.getByRole('button', { name: 'Day before' }).click();
  await expect(leaf(before)).toBeVisible();
  await expect(leaf(today)).toHaveCount(0);

  await book.getByRole('button', { name: 'Write on this day' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('textbox', { name: 'Amount' }).fill('4321');
  await form.getByRole('button', { name: 'Milk' }).click();
  await form.getByRole('button', { name: /^Save/ }).click();
  await expect(form).toHaveCount(0);
  await expect(book.getByRole('list', { name: 'Entries of this day' }).getByText('₹4,321')).toBeVisible();

  await page.reload(); // the phone remembers the choice
  await book.getByRole('button', { name: 'Close book' }).click();
  await expect(page.getByRole('region', { name: 'This month' })).toBeVisible();
  await expect(book).toHaveCount(0);
});
