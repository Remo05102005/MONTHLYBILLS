const fs = require('fs');
const http = require('http');
const path = require('path');
const { format, subMonths } = require('date-fns');
const { test: plain } = require('@playwright/test');
const { test, expect, shown, signIn } = require('./helpers');
const { newAccount, fill, stored } = require('./data');

// Where the parts of the app meet: no internet, undo, the reports, two accounts on one phone and a new version.

const values = (list) => Object.values(list || {});
const now = new Date();
const thisMonth = format(now, 'MM_yyyy');
const monthBefore = format(subMonths(now, 1), 'MM_yyyy');
const homeTotal = (page) => page.getByText('Total Expense').locator('xpath=../..').getByText(/^(₹|–)/);
const spent = (page) => page.getByText(/^Spent( so far)?$/, { exact: true }).locator('xpath=..').getByText(/^₹/).first();
const nothingWaits = (page) => expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((name) => name.startsWith('waiting'))), { timeout: 40000 }).toEqual([]);
const form = (page) => page.getByRole('dialog');
const row = (page, note) => page.locator('.row').filter({ hasText: note });

const add = async (page, amount, note) => {
  await page.locator('.MuiFab-root').filter({ has: page.getByTestId('AddIcon') }).click();
  await form(page).getByLabel('Amount').fill(String(amount));
  await form(page).getByRole('button', { name: 'Vegetables' }).click();
  await form(page).getByPlaceholder(/note/i).fill(note);
  await form(page).getByRole('button', { name: /^Save/ }).click();
  await expect(form(page)).toBeHidden();
};

const edit = async (page, note, { amount, toMonthBefore }) => {
  await row(page, note).getByRole('button', { name: 'Edit transaction' }).click();
  if (amount) {
    await page.getByLabel('Amount').click(); // the commas go away, as on a phone
    await page.getByLabel('Amount').fill(String(amount));
  }
  if (toMonthBefore) {
    await form(page).getByLabel('Change date').click();
    await page.getByLabel('Previous month').click();
    await page.waitForTimeout(500);
    await page.getByRole('gridcell', { name: '15', exact: true }).first().click();
    await page.getByRole('button', { name: 'OK' }).click();
  }
  await page.getByRole('button', { name: /^Update/ }).click();
  await expect(form(page)).toBeHidden();
};

const remove = async (page, note) => {
  await row(page, note).getByRole('button', { name: 'Delete transaction' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(row(page, note)).toHaveCount(0);
};

/** Home and the report show the same total, without loading the app again. */
const agree = async (page, total) => {
  const text = `₹${total.toLocaleString('en-IN')}`;
  await expect(homeTotal(page)).toHaveText(text);
  await page.getByRole('button', { name: /report/i }).first().click();
  await expect(spent(page)).toHaveText(text);
  await page.goBack();
  await expect(homeTotal(page)).toHaveText(text);
};

const atHome = async (page) => {
  const account = await newAccount();
  await signIn(page, account);
  await page.waitForTimeout(7000); // the report and the month before are got ready
  return account;
};

test('changes without internet show in Home and in the report, and arrive as they were last', async ({ page, context }) => {
  const { uid } = await atHome(page);
  await add(page, 100, 'stays');
  await add(page, 200, 'moves');
  await add(page, 400, 'goes');
  await agree(page, 700);

  await context.setOffline(true);
  await add(page, 1000, 'new one');
  await agree(page, 1700);
  await edit(page, 'new one', { amount: 2000 });
  await agree(page, 2700);
  await edit(page, 'moves', { amount: 250, toMonthBefore: true });
  await expect(row(page, 'moves')).toHaveCount(0);
  await agree(page, 2500);
  await remove(page, 'goes');
  await agree(page, 2100);

  await context.setOffline(false);
  await nothingWaits(page);
  await agree(page, 2100);
  expect(values(await stored(uid, `transactions/${thisMonth}`)).map((t) => t.amount).sort()).toEqual([100, 2000]);
  expect(values(await stored(uid, `transactions/${monthBefore}`))).toMatchObject([{ amount: 250, description: 'moves' }]);
  expect(values(await stored(uid, 'trash'))).toMatchObject([{ data: { amount: 400 } }]);
});

test('the same, when the app was closed before the internet came back', async ({ page, context }) => {
  const { uid } = await atHome(page);
  await add(page, 200, 'moves');
  await add(page, 400, 'goes');
  await page.waitForTimeout(5000);
  await context.setOffline(true);
  await add(page, 1000, 'new one');
  await edit(page, 'new one', { amount: 2000 });
  await edit(page, 'moves', { amount: 250, toMonthBefore: true });
  await remove(page, 'goes');
  await expect(homeTotal(page)).toHaveText('₹2,000');
  await page.close();
  await context.setOffline(false);
  const next = await context.newPage();
  await next.goto('/');
  await shown(next);
  await nothingWaits(next);
  await agree(next, 2000);
  expect(values(await stored(uid, `transactions/${thisMonth}`)).map((t) => t.amount)).toEqual([2000]);
  expect(values(await stored(uid, `transactions/${monthBefore}`))).toMatchObject([{ amount: 250 }]);
  expect(values(await stored(uid, 'trash'))).toMatchObject([{ data: { amount: 400 } }]);
});

for (const isClosed of [false, true]) {
  test(`a delete without internet can be undone at once${isClosed ? ', also when the app is closed then' : ''}`, async ({ page, context }) => {
    const { uid } = await atHome(page);
    await add(page, 300, 'by mistake');
    await expect(homeTotal(page)).toHaveText('₹300');
    await context.setOffline(true);
    await remove(page, 'by mistake');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(row(page, 'by mistake')).toHaveCount(1);
    await expect(homeTotal(page)).toHaveText('₹300');
    if (isClosed) {
      const next = await context.newPage();
      await page.close();
      page = next;
      await context.setOffline(false);
      await page.goto('/');
      await shown(page);
    }
    await context.setOffline(false);
    await nothingWaits(page);
    await agree(page, 300);
    expect(values(await stored(uid, `transactions/${thisMonth}`))).toMatchObject([{ amount: 300 }]);
    expect(await stored(uid, 'trash')).toBeNull();
  });
}

test('a delete that was undone can be edited and deleted again', async ({ page }) => {
  const { uid } = await atHome(page);
  await add(page, 300, 'back and forth');
  await remove(page, 'back and forth');
  await page.getByRole('button', { name: 'Undo' }).click();
  await agree(page, 300);
  await edit(page, 'back and forth', { amount: 350 });
  await agree(page, 350);
  await remove(page, 'back and forth');
  await expect(homeTotal(page)).toHaveText('₹0');
  expect(values(await stored(uid, 'trash'))).toMatchObject([{ data: { amount: 350 } }]);
});

test('what one account could not send waits for that account only', async ({ page, context }) => {
  const first = await atHome(page);
  await context.setOffline(true);
  await add(page, 4321, 'of the first');
  await expect(homeTotal(page)).toHaveText('₹4,321');
  await page.evaluate(() => { window.history.pushState({}, '', '/profile'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await page.getByRole('button', { name: /log ?out/i }).last().click();
  await expect(page).toHaveURL('/login');
  await context.setOffline(false);

  const second = await newAccount();
  await signIn(page, second);
  await expect(homeTotal(page)).toHaveText('₹0');
  await expect(page.getByText('of the first')).toHaveCount(0);
  await add(page, 55, 'of the second');
  await agree(page, 55);
  expect(await stored(first.uid, 'transactions')).toBeNull();
  await page.goto('/profile');
  await page.getByRole('button', { name: /log ?out/i }).click();
  await expect(page).toHaveURL('/login');

  await signIn(page, first);
  await expect(homeTotal(page)).toHaveText('₹4,321');
  await nothingWaits(page);
  await expect.poll(async () => values(await stored(first.uid, `transactions/${thisMonth}`)).length).toBe(1);
  expect(values(await stored(second.uid, `transactions/${thisMonth}`))).toMatchObject([{ amount: 55 }]);
});

/** The app itself on a website of its own, where a new version can go live. Then the old files are gone, as on Netlify. */
const website = async () => {
  const build = path.join(__dirname, '.app/build');
  const state = { version: 1 };
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.html': 'text/html' };
  const server = http.createServer((request, response) => {
    let { pathname } = new URL(request.url, 'http://x');
    const own = state.version === 1 ? '/static/js/' : `/static/v${state.version}/`;
    let name = pathname.startsWith(own) ? pathname.replace(own, '/static/js/') : pathname;
    if (pathname.startsWith('/static/') && !pathname.startsWith(own)) name = '/index.html';
    let file = path.join(build, name);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(build, 'index.html');
    const type = types[path.extname(file)] || 'application/octet-stream';
    let body = fs.readFileSync(file);
    if (/script|html|json/.test(type) && state.version > 1 && name !== '/sw.js') body = String(body).replaceAll('static/js/', own.slice(1));
    response.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' });
    response.end(body);
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  return { state, address: `http://127.0.0.1:${server.address().port}`, stop: () => { server.close(); server.closeAllConnections(); } };
};

// The website answers with a page for a script that is gone. So here `plain`: that is an error on the page, and expected.
plain.describe('a new version goes live while the app is open', () => {
  let site;
  plain.beforeEach(async () => { site = await website(); });
  plain.afterEach(() => site.stop());

  const open = async (page) => {
    const account = await newAccount();
    await fill(account.uid);
    await page.goto(`${site.address}/login`);
    await page.locator('#email').fill(account.email);
    await page.locator('#password').fill(account.password);
    await page.locator('button[type=submit]').click();
    await expect(homeTotal(page)).toHaveText(/₹[1-9]/);
    return account;
  };
  const versionOf = (page) => page.evaluate(() => (document.querySelector('script[src*="/static/v2/"]') ? 2 : 1));

  plain('a form that is being filled in is saved, and the next pages open', async ({ page }) => {
    const { uid } = await open(page);
    await page.locator('.MuiFab-root').filter({ has: page.getByTestId('AddIcon') }).click();
    await form(page).getByLabel('Amount').fill('777');
    site.state.version = 2;
    await form(page).getByRole('button', { name: 'Vegetables' }).click();
    await form(page).getByRole('button', { name: /^Save/ }).click();
    await expect(form(page)).toBeHidden();
    await expect.poll(async () => values(await stored(uid, `transactions/${thisMonth}`)).filter((t) => t.amount === 777).length).toBe(1);
    const total = await homeTotal(page).innerText();
    await page.getByRole('button', { name: /report/i }).first().click();
    await expect(spent(page)).toHaveText(total);
    expect(await versionOf(page)).toBe(2);
  });

  plain('the PDF of the report can still be made', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: /report/i }).first().click();
    await expect(spent(page)).toHaveText(/₹[1-9]/);
    site.state.version = 2;
    const make = page.getByRole('button', { name: 'Share or save as PDF' });
    await make.click();
    await expect.poll(() => versionOf(page).catch(() => 0)).toBe(2);
    await make.click();
    await expect(page.getByRole('dialog').locator('canvas').first()).toBeVisible();
  });

  plain('the PDF of a day can still be made', async ({ page }) => {
    await open(page);
    site.state.version = 2;
    await page.locator('.dayHead').first().click();
    await page.getByRole('button', { name: /Share PDF/ }).click();
    await expect.poll(() => versionOf(page).catch(() => 0)).toBe(2);
    await page.locator('.dayHead').first().click();
    await page.getByRole('button', { name: /Share PDF/ }).click();
    await expect(page.getByRole('dialog').locator('canvas').first()).toBeVisible();
  });
});
