const { test, expect, shown, signIn } = require('./helpers');
const { newAccount, fill, stored, change, removeAccount } = require('./data');

// The real backup server (netlify/functions/backup.mjs), with its storage in memory and the pretend main database.
const startServer = async () => {
  const { createHandler } = await import('../netlify/functions/backup.mjs');
  const { memoryStore } = await import('../netlify/memoryStore.mjs');
  const store = memoryStore();
  const world = { isDown: false, store };
  const serve = createHandler({
    verify: async (request) => {
      const token = request.headers.get('authorization')?.slice(7);
      return { uid: JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).user_id };
    },
    openStore: () => store,
    database: () => (world.isDown ? 'http://127.0.0.1:9' : 'http://127.0.0.1:9000/?ns=demo-checks-default-rtdb'),
  });
  world.answer = async (route) => {
    const request = route.request();
    const response = await serve(new Request(request.url(), { method: request.method(), headers: request.headers(), body: request.postData() ?? undefined }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() }).catch(() => {});
  };
  return world;
};

/** A phone whose way to the main database can be cut: cut() and mend(). */
const phone = async (context, world) => {
  let isCut = world.isDown;
  const open = new Set();
  await context.route('**/api/backup', world.answer);
  await context.route('http://127.0.0.1:9000/**', (route) => (isCut ? route.abort() : route.continue()));
  await context.routeWebSocket(/127\.0\.0\.1:9000/, (socket) => {
    if (isCut) { socket.close(); return; }
    socket.connectToServer();
    open.add(socket);
  });
  return {
    cut: () => { isCut = true; open.forEach((socket) => socket.close()); open.clear(); },
    mend: () => { isCut = false; },
  };
};

const copied = (world, uid) => expect.poll(() => world.store.saved.has(`${uid}/now`), { timeout: 30000 }).toBe(true);
const notice = (page) => page.getByRole('button', { name: 'Profile, with a notice' });

const addExpense = async (page, amount) => {
  await page.locator('.MuiFab-root').filter({ has: page.getByTestId('AddIcon') }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Amount').fill(String(amount));
  await form.getByRole('button', { name: 'Vegetables' }).click();
  await form.getByRole('button', { name: /^Save/ }).click();
  await expect(form).toBeHidden();
};
const amounts = async (uid) => Object.values((await stored(uid, 'transactions')) || {}).flatMap((month) => Object.values(month).map(({ amount }) => amount));

test('the main database goes away: both phones go on with the backup, and everything arrives once', async ({ page, context, browser }) => {
  test.setTimeout(150000);
  const world = await startServer();
  const first = await phone(context, world);
  const account = await newAccount();
  await fill(account.uid);
  await signIn(page, account);
  await copied(world, account.uid);

  world.isDown = true;
  first.cut();
  await expect(notice(page)).toBeVisible({ timeout: 40000 });
  await addExpense(page, 4321);
  await expect(page.getByText('4,321').first()).toBeVisible();

  // A phone that has never seen this account
  const other = await browser.newContext();
  const second = await phone(other, world);
  const page2 = await other.newPage();
  await signIn(page2, account);
  await expect(page2.getByText('4,321').first()).toBeVisible({ timeout: 40000 });
  await addExpense(page2, 8765);
  await expect(page2.getByText('8,765').first()).toBeVisible();
  await page2.goto('/todo');
  await expect(page2.getByText('Open one')).toBeVisible();
  await page2.goto('/profile');
  await expect(page2.getByText('The main database has not answered since')).toBeVisible();
  expect(await amounts(account.uid)).not.toContain(4321);

  world.isDown = false;
  first.mend();
  second.mend();
  await expect(page2.getByText('The main database works again.')).toBeVisible({ timeout: 90000 });
  await page.evaluate(() => window.dispatchEvent(new Event('online'))); // the person returns
  await expect.poll(async () => (await amounts(account.uid)).filter((amount) => [4321, 8765].includes(amount)).sort(), { timeout: 60000 }).toEqual([4321, 8765]);
  await page2.goto('/');
  await expect(page2.getByText('4,321').first()).toBeVisible();
  await other.close();
  await removeAccount(account.uid);
});

test('the main database is emptied: nothing disappears from the screen, and one tap puts everything back', async ({ page, context }) => {
  const world = await startServer();
  await phone(context, world);
  const account = await newAccount();
  await fill(account.uid);
  await signIn(page, account);
  await copied(world, account.uid);
  const before = await amounts(account.uid);

  for (const part of ['transactions', 'todos', 'weights', 'settings', 'displayName']) await change(account.uid, part, null);
  await page.reload();
  await expect(notice(page)).toBeVisible({ timeout: 40000 });
  await page.goto('/todo');
  await expect(page.getByText('Open one')).toBeVisible();
  await page.goto('/profile');
  await shown(page);
  await page.getByRole('button', { name: 'Put them back' }).click();
  await expect(page.getByText('The main database works again.')).toBeVisible({ timeout: 40000 });
  expect((await amounts(account.uid)).sort()).toEqual(before.sort());
  expect(await stored(account.uid, 'displayName')).toBe('Test Person');
  await page.goto('/todo');
  await expect(page.getByText('Open one')).toBeVisible();
  await removeAccount(account.uid);
});

test('only this phone has no way to the main database: it does not go on the backup', async ({ page, context }) => {
  const world = await startServer();
  const first = await phone(context, world);
  const account = await newAccount();
  await fill(account.uid);
  await signIn(page, account);
  await copied(world, account.uid);
  const asked = page.waitForResponse('**/api/backup', { timeout: 40000 });
  first.cut();
  await asked;
  await page.waitForTimeout(3000);
  await expect(notice(page)).toHaveCount(0);
  // Saved on the phone, as always without internet, and sent when the way is there again.
  await addExpense(page, 1234);
  first.mend();
  await expect.poll(() => amounts(account.uid), { timeout: 40000 }).toContain(1234);
  // And the copy has it as well.
  const { gunzipSync } = require('zlib');
  await expect.poll(() => gunzipSync(Buffer.from(world.store.saved.get(`${account.uid}/now`).value)).includes('"amount":1234'), { timeout: 40000 }).toBe(true);
  await removeAccount(account.uid);
});
