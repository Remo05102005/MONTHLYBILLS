const { test, expect } = require('@playwright/test');
const { newAccount } = require('./data');

// The other checks fail on any crash. Here something is broken on purpose, to see what the person gets.
const SECRET = 'Milk 450 for Asha';

const signIn = async (page, { email, password }) => {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL('/');
};

test('a page that breaks says so, the menu still works, and a note without private words is kept', async ({ page, request }) => {
  const account = await newAccount();
  await signIn(page, account);
  await page.addInitScript((secret) => {
    // The weight page draws a form, and that now fails
    const { createElement } = document;
    document.createElement = function (...args) {
      if (window.location.pathname === '/weight' && String(args[0]) === 'form') throw new TypeError(secret);
      return createElement.apply(this, args);
    };
  }, SECRET);
  await page.goto('/weight');
  await expect(page.getByText('This page could not be shown')).toBeVisible();

  const notes = `http://127.0.0.1:9000/users/${account.uid}/appErrors.json?ns=demo-checks-default-rtdb`;
  const read = async () => (await request.get(notes, { headers: { Authorization: 'Bearer owner' } })).json();
  await expect.poll(read).not.toBeNull();
  const [note] = Object.values(await read());
  expect(note).toMatchObject({ kind: 'TypeError', page: '/weight', count: 1 });
  expect(note.where).toMatch(/\.js:\d+:\d+/);
  // Without the places in the code: their numbers can hold a 450 by chance.
  expect(JSON.stringify(note).replace(/\.js:\d+:\d+/g, '.js')).not.toMatch(/Milk|450|Asha|@/);

  await page.getByRole('button', { name: 'open drawer' }).click();
  await page.getByRole('presentation').getByRole('button', { name: 'Todo', exact: true }).click();
  await expect(page.getByLabel('Add a task')).toBeVisible();
  await expect(page.getByText('This page could not be shown')).toHaveCount(0);
});

for (const [name, answer] of [
  ['cannot be loaded', (route) => route.abort()],
  ['breaks at once', (route) => route.fulfill({ contentType: 'application/javascript', body: 'throw new Error("broken")' })],
]) {
  test(`an app that ${name} says so, and starts again with the button`, async ({ page }) => {
    await page.route('**/static/js/main.*.js', answer);
    await page.goto('/login');
    await expect(page.getByText('The app could not start')).toBeVisible();
    await page.unroute('**/static/js/main.*.js');
    await page.getByRole('button', { name: 'Load again' }).click();
    await expect(page.locator('#email')).toBeVisible();
  });
}
