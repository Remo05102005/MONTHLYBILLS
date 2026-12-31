const { test, expect, signIn } = require('./helpers');
const { newAccount, stored } = require('./data');

// The ways through the add expense form that the other checks do not take.

const open = async (page) => {
  await page.locator('.MuiFab-root').filter({ has: page.getByTestId('AddIcon') }).click();
  return page.getByRole('dialog').first();
};
const save = (form) => form.getByRole('button', { name: /^(Save|Update)/ }).click();
const expenses = async (uid) => Object.values(await stored(uid, 'transactions') || {}).flatMap((month) => Object.values(month));

test('the form names what is missing, and saves the text that was typed for Others', async ({ page }) => {
  const user = await newAccount();
  await signIn(page, user);
  const form = await open(page);

  await save(form);
  await expect(form.getByText('Pick a category')).toBeVisible();
  await expect(form.getByText('Enter an amount')).toBeVisible();

  await form.getByLabel('Amount', { exact: true }).fill('1,250.50');
  await form.getByRole('button', { name: 'Others' }).click();
  await save(form);
  await expect(form.getByText('Pick a subcategory')).toBeVisible();
  await form.getByRole('button', { name: 'Other', exact: true }).click();
  await save(form);
  await expect(form.getByText('Say what it was for')).toBeVisible();
  await form.getByLabel('What was it for?').fill('Gift for Ravi');
  await form.getByLabel('Note', { exact: true }).fill('Birthday');
  await save(form);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => expenses(user.uid)).toMatchObject([{ type: 'expense', category: 'Others', subCategory: 'Gift for Ravi', amount: 1250.5, description: 'Birthday' }]);

  // Opened again to change it, the text is still there.
  await page.getByText('Gift for Ravi').first().click();
  await page.getByRole('button', { name: 'Edit transaction' }).click();
  await expect(form.getByLabel('Amount', { exact: true })).toHaveValue('1,250.5');
  await form.getByRole('button', { name: 'Change category' }).click();
  await form.getByRole('button', { name: 'Bills' }).click();
  await form.getByRole('button', { name: 'Rent' }).click();
  await save(form);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => expenses(user.uid)).toMatchObject([{ category: 'Bills', subCategory: 'Rent', amount: 1250.5, description: 'Birthday' }]);
});

test('a subcategory can be added and deleted, and closing asks before an entry is lost', async ({ page }) => {
  const user = await newAccount();
  await signIn(page, user);
  const form = await open(page);

  await form.getByRole('button', { name: 'Milk' }).click();
  await form.getByRole('button', { name: 'Add a subcategory' }).click();
  await form.getByLabel('New subcategory').fill('Buffalo');
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(form.getByText('Buffalo')).toBeVisible();
  await expect.poll(() => stored(user.uid, 'customSubcategories/Milk')).toMatchObject({ buffalo: { name: 'Buffalo' } });

  await form.getByRole('button', { name: 'Close' }).click();
  await form.getByRole('button', { name: 'Keep editing' }).click();
  await form.getByRole('button', { name: 'Change category' }).click();
  await form.getByRole('button', { name: 'Milk' }).click();
  await form.getByRole('button', { name: 'Buffalo' }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(form.getByRole('button', { name: 'Buffalo' })).toHaveCount(0);
  await expect.poll(() => stored(user.uid, 'customSubcategories')).toBeNull();

  await form.getByRole('button', { name: 'Close' }).click();
  await form.getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await expenses(user.uid)).toEqual([]);
});

test('a note is saved on its day without an amount, shows in the diary and in the PDF, and can be changed and deleted', async ({ page }) => {
  const user = await newAccount();
  await signIn(page, user);
  const form = await open(page);
  await form.getByRole('tab', { name: 'note' }).click();
  await expect(form.getByLabel('Amount', { exact: true })).toHaveCount(0);
  await save(form);
  await expect(form.getByText('Write something first')).toBeVisible();
  await form.getByLabel('Note text').fill('Invested 50,000 in gold\nLocker 12');
  await save(form);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Note saved.')).toBeVisible();
  await expect.poll(() => expenses(user.uid)).toEqual([{ type: 'note', description: 'Invested 50,000 in gold\nLocker 12', date: expect.any(String) }]);

  await page.getByRole('button', { name: 'Edit note' }).click();
  await form.getByLabel('Note text').fill('Invested 60,000 in gold');
  await save(form);
  await expect.poll(() => expenses(user.uid)).toMatchObject([{ type: 'note', description: 'Invested 60,000 in gold' }]);
  await expect(page.getByText('1 note', { exact: true })).toBeVisible();

  await page.goto('/report');
  await expect(page.getByRole('region', { name: 'Diary' }).getByText('Invested 60,000 in gold')).toBeVisible();
  await page.getByRole('button', { name: 'Share or save as PDF' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.goto('/');
  await page.getByRole('button', { name: 'Delete note' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => expenses(user.uid)).toEqual([]);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('The note is back.')).toBeVisible();
  await expect.poll(() => expenses(user.uid)).toMatchObject([{ type: 'note' }]);
});
