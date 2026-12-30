const { test, expect, signIn } = require('./helpers');
const { newAccount } = require('./data');

test('an expense counts in the month, and its day opens as a PDF', async ({ page }) => {
  await signIn(page, await newAccount());
  await page.locator('.MuiFab-root').filter({ has: page.getByTestId('AddIcon') }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Amount').fill('1234');
  await form.getByRole('button', { name: 'Vegetables' }).click();
  await form.getByRole('button', { name: /^Save/ }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('₹-1,234', { exact: true })).toBeVisible(); // what is left of the month
  await expect(page.getByText('1 active days')).toBeVisible();

  await page.locator('.dayHead').click();
  await page.getByRole('dialog').getByRole('button', { name: /share/i }).last().click();
  await expect(page.getByText(/^Day Summary - /).first()).toBeVisible();
  await expect(page.getByRole('dialog').last().locator('canvas, iframe, img').first()).toBeVisible();
});
