const { test, expect } = require('@playwright/test');
const { newAccount, fill, addChats } = require('./data');

// The assistant with a pretend model. Everything else is real: the tools, the chart, the database and its rules.
const model = async (page) => {
  await page.route('**/api/ai', async (route) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return; }
    const year = new Date().getFullYear();
    const { contents } = route.request().postDataJSON();
    const last = contents[contents.length - 1].parts[0];
    const call = (name, args) => [{ functionCall: { name, args } }];
    let parts = [{ text: 'That is all.' }];
    if (last.text === 'Show my spending') parts = call('summarize_transactions', { start_date: `${year - 1}-01-01`, end_date: `${year}-12-31`, type: 'expense', group_by: 'category' });
    if (last.functionResponse?.response.result_id) parts = call('show_chart', { title: 'By category', result_id: last.functionResponse.response.result_id });
    await route.fulfill({ headers: cors, json: { content: { role: 'model', parts }, finishReason: 'STOP', model: 'pretend' } });
  });
};

const open = async (page, { email, password }) => {
  await model(page);
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL('/');
  await page.goto('/subbarao/timeline');
};

const ask = async (page, question) => {
  await page.getByLabel('Your message').fill(question);
  await page.getByRole('button', { name: 'Send' }).click();
};

test('the assistant draws a chart, and the chat is there again later', async ({ page }) => {
  const account = await newAccount();
  await fill(account.uid);
  await open(page, account);
  await ask(page, 'Show my spending');
  await expect(page.getByRole('region', { name: 'By category' })).toContainText('Vegetables');
  await expect(page.getByText('That is all.')).toBeVisible();
  await page.waitForTimeout(1000); // the answer is on the screen before the database has it
  await page.reload();
  await page.getByRole('button', { name: 'Past chats' }).click();
  await page.getByRole('button', { name: /^Show my spending/ }).click();
  await expect(page.getByRole('region', { name: 'By category' })).toContainText('Vegetables');
});

test('old chats come 30 at a time, and a new message goes to the end of a long chat', async ({ page }) => {
  const account = await newAccount();
  await addChats(account.uid, { chats: 40, messages: 12 });
  await open(page, account);
  await page.getByRole('button', { name: 'Past chats' }).click();
  const chats = page.getByRole('button', { name: /^Old chat/ });
  await expect(chats).toHaveCount(30);
  await expect(chats.first()).toContainText('Old chat 40');
  // Nothing is wider than the phone, or the chat slides sideways and taps miss.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.getByRole('button', { name: 'Show older chats' }).click();
  await expect(chats).toHaveCount(40);
  await expect(chats.last()).toContainText('Old chat 1');
  await chats.first().click();
  await expect(page.getByText('Question 12', { exact: true })).toBeVisible();
  await ask(page, 'One more');
  await expect(page.getByText('That is all.')).toBeVisible();
  await page.waitForTimeout(1000);
  await page.reload();
  await page.getByRole('button', { name: 'Past chats' }).click();
  await chats.first().click();
  // All old messages are still there, and the new one is the last.
  await expect(page.getByText(/^(Question \d+|One more)$/)).toHaveText([...Array(12).keys()].map((i) => `Question ${i + 1}`).concat('One more'));
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL('/');
});
