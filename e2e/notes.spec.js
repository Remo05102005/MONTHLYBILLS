const { test, expect, signIn } = require('./helpers');
const { newAccount, stored } = require('./data');

test('an overall note is written from Home, changed, deleted and put back', async ({ page }) => {
  const account = await newAccount();
  await signIn(page, account);
  await page.getByRole('button', { name: /^Overall notes/ }).click();
  await expect(page).toHaveURL('/notes');
  const list = page.getByRole('list', { name: 'Overall notes' });
  const words = page.getByRole('textbox', { name: 'Note text' });
  const window = page.getByRole('dialog');

  await page.getByRole('button', { name: 'Write a note' }).click();
  await words.fill('Locker 12\nState Bank');
  await page.keyboard.press('Escape'); // asked first, so that nothing typed is lost
  await window.getByRole('button', { name: 'Keep editing' }).click();
  await window.getByRole('button', { name: 'Save' }).click();
  await expect(list.getByText('State Bank')).toBeVisible();

  await list.getByRole('button').click();
  await words.fill('Locker 14\nState Bank');
  await window.getByRole('button', { name: 'Save' }).click();
  await expect(list.getByText('Locker 14')).toBeVisible();
  await expect.poll(async () => Object.values(await stored(account.uid, 'notes')).map((note) => note.text)).toEqual(['Locker 14\nState Bank']);
  expect(await stored(account.uid, 'transactions')).toBeNull(); // the day notes are something else

  await list.getByRole('button').click();
  await window.getByRole('button', { name: 'Delete' }).click();
  await expect(list).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(list.getByText('Locker 14')).toBeVisible();
  await expect.poll(() => stored(account.uid, 'trash')).toBeNull();

  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Overall notes \(1\)/ })).toContainText('Locker 14');
});

test('an overall note written without internet is sent at the next visit', async ({ page, context }) => {
  const account = await newAccount();
  await signIn(page, account);
  await page.goto('/notes');
  await expect(page.getByText('No overall notes yet.')).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Write a note' }).click();
  await page.getByRole('textbox', { name: 'Note text' }).fill('Written offline');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Written offline')).toBeVisible();
  await expect(page.getByText('No internet. Saved on this phone')).toBeVisible();
  await page.close(); // what Firebase itself kept is gone now
  await context.setOffline(false);
  const again = await context.newPage();
  await again.goto('/notes');
  await expect(again.getByText('Written offline')).toBeVisible();
  await expect.poll(async () => Object.values((await stored(account.uid, 'notes')) || {}).map((note) => note.text)).toEqual(['Written offline']);
});
