const fs = require('fs');
const path = require('path');
const { test: base, expect } = require('@playwright/test');
const { newAccount, fill } = require('./data');

// Every address in the app, read from the app itself, so that a new page is checked without a change here.
const source = fs.readFileSync(path.join(__dirname, '../src/App.js'), 'utf8');
const pages = [...source.matchAll(/<Route\s+path="(\/[^":*]*)"/g)].map((match) => match[1]);

// A test fails when any script on the page crashes, also when the screen still looks fine.
const test = base.extend({
  page: async ({ page }, use) => {
    const crashes = [];
    page.on('pageerror', (error) => crashes.push(error.stack || String(error)));
    page.on('crash', () => crashes.push('The browser tab crashed'));
    page.on('console', (message) => {
      if (message.type() === 'error' && message.text().startsWith('This page stopped working')) crashes.push(message.text());
    });
    // Something that the Content-Security-Policy in netlify.toml does not allow.
    page.on('console', (message) => { if (/Content Security Policy/.test(message.text())) crashes.push(message.text()); });
    await use(page);
    expect(crashes, 'crashes on the page').toEqual([]);
  },
});

const shown = async (page) => {
  await expect.poll(() => page.locator('body').innerText().then((text) => text.trim().length), { message: 'the page is empty' }).toBeGreaterThan(20);
  await expect(page.getByRole('progressbar', { name: 'Loading' })).toHaveCount(0);
  await expect(page.getByText('This page could not be shown')).toHaveCount(0);
};

const signIn = async (page, { email, password }) => {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL('/');
  await shown(page);
};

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
  const menu = page.getByRole('presentation').getByRole('list');
  await page.getByRole('button', { name: 'open drawer' }).click();
  const names = await menu.getByRole('button').allInnerTexts();
  expect(names.length).toBeGreaterThan(4);
  for (const name of names) {
    await test.step(name, async () => {
      if (!(await menu.isVisible())) await page.getByRole('button', { name: 'open drawer' }).click();
      await menu.getByRole('button', { name, exact: true }).click();
      await expect(menu).toBeHidden();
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
