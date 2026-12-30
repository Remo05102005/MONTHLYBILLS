const { test, expect, signIn } = require('./helpers');
const { newAccount, fill, addChats, stored } = require('./data');

// The assistant with a pretend model. Everything else is real: the tools, the chart, the database and its rules.
const FULL = 'Most of your money went to **milk**.\n\n### What stands out\n- You bought them often, in small amounts.\n- The rest is spread over many small things.\n\n### What you could do\n1. Buy milk for two days at a time.\n2. Look at this again next month.';
const model = async (page, { wait = 0 } = {}) => {
  await page.route('**/api/ai', async (route) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return; }
    const year = new Date().getFullYear();
    const { contents } = route.request().postDataJSON();
    const last = contents[contents.length - 1].parts[0];
    const call = (name, args) => [{ functionCall: { name, args } }];
    if (wait) await new Promise((r) => { setTimeout(r, wait); });
    let parts = [{ text: wait ? FULL : 'That is all.' }];
    if (last.text === 'Show my spending') parts = call('summarize_transactions', { start_date: `${year - 1}-01-01`, end_date: `${year}-12-31`, type: 'expense', group_by: 'category' });
    if (last.text === 'Explain my spending') parts = [{ text: 'Let me look at what you bought.' }, ...call('summarize_transactions', { start_date: `${year - 1}-01-01`, end_date: `${year}-12-31`, type: 'expense', group_by: 'category' })];
    if (last.text === 'Add milk') parts = call('add_transaction', { type: 'expense', amount: 50, category: 'Milk' });
    if (last.functionResponse?.response.their_words === 'it was 60') parts = call('add_transaction', { type: 'expense', amount: 60, category: 'Milk' });
    const plan = (...states) => ({ functionCall: { name: 'plan_work', args: { steps: ['Look at last month', 'Add the petrol'].map((task, i) => ({ task, state: states[i] })) } } });
    if (last.text === 'Add two') parts = call('add_transactions', { records: [{ type: 'expense', amount: 50, category: 'Milk' }, { type: 'expense', amount: 70, category: 'Eggs' }] });
    if (last.text === 'Do both') parts = [plan('open', 'open'), ...call('list_categories', {})];
    if (last.functionResponse?.name === 'plan_work' && last.functionResponse.response.open.length === 2) parts = [plan('done', 'open'), ...call('add_transaction', { type: 'expense', amount: 500, category: 'Petrol', subcategory: 'Bike' })];
    if (last.text === 'No, my to-dos') parts = [{ text: 'You have no to-dos. Do you want to add one?' }];
    if (last.text === 'Look into it') parts = [{ text: "I'm looking into it." }];
    if (last.text?.includes('DONE') && contents[contents.length - 2].parts[0].text.includes('looking')) parts = call('list_categories', {});
    if (last.text === 'Milk 50 and petrol 500') {
      parts = call('add_transactions', { records: [{ type: 'expense', amount: 50, category: 'Milk' }, { type: 'expense', amount: 500, category: 'Petrol', subcategory: 'Bike', note: 'full tank on the way to work' }] });
    }
    if (last.functionResponse?.response.result_id) parts = call('show_chart', { title: 'By category', result_id: last.functionResponse.response.result_id });
    await route.fulfill({ headers: cors, json: { content: { role: 'model', parts }, finishReason: 'STOP', model: 'pretend' } });
  });
};

const open = async (page, account, options) => {
  await model(page, options);
  await signIn(page, account);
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

test('it shows what it is doing while it works, and then a full answer', async ({ page }, info) => {
  const account = await newAccount();
  await fill(account.uid);
  await open(page, account, { wait: 1500 });
  await ask(page, 'Explain my spending');
  await expect(page.getByRole('status')).toHaveText('Reading your question…');
  await expect(page.getByText('Let me look at what you bought.')).toBeVisible();
  await expect(page.getByText(/\d+ entries, ₹.* spent/)).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Putting the answer together…');
  await page.screenshot({ path: info.outputPath('working.png') });
  await expect(page.getByRole('heading', { name: 'What stands out' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveCount(0);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: info.outputPath('answer.png') });
  await page.getByRole('button', { name: /^2 steps in/ }).click();
  await expect(page.getByText('Drawing the chart')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('it does not stop at a promise', async ({ page }) => {
  await open(page, await newAccount());
  await ask(page, 'Look into it');
  await expect(page.getByText('That is all.')).toBeVisible();
  await page.getByRole('button', { name: /^1 step in/ }).click();
  await expect(page.getByText('Checking your categories')).toBeVisible();
});

test('several expenses are saved with one tap', async ({ page }, info) => {
  await open(page, await newAccount());
  await ask(page, 'Milk 50 and petrol 500');
  const card = page.getByRole('group', { name: 'Add these 2 records?' });
  await expect(card).toContainText('₹550');
  await page.screenshot({ path: info.outputPath('several.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('That is all.')).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('₹550').first()).toBeVisible();
});

test('after Not right it asks what to change, and shows the new version', async ({ page }, info) => {
  await open(page, await newAccount());
  await ask(page, 'Add milk');
  await expect(page.getByRole('group', { name: 'Add this expense?' })).toContainText('₹50');
  await page.getByRole('button', { name: 'Not right' }).click();
  await expect(page.getByText('What should I change? Write it below.')).toBeVisible();
  await expect(page.getByLabel('Your message')).toBeFocused();
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('not-right.png') });
  await ask(page, 'it was 60');
  await expect(page.getByRole('group', { name: 'Add this expense?' })).toContainText('₹60');
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('new-version.png') });
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('That is all.')).toBeVisible();
});

test('a message while it works changes its direction', async ({ page }, info) => {
  const account = await newAccount();
  await fill(account.uid);
  await open(page, account, { wait: 2000 });
  await ask(page, 'Explain my spending');
  await expect(page.getByText(/\d+ entries, ₹.* spent/)).toBeVisible();
  await page.getByLabel('Your message').fill('No, my to-dos');
  await page.screenshot({ path: info.outputPath('steering.png') });
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('You have no to-dos. Do you want to add one?')).toBeVisible();
  await expect(page.getByRole('region', { name: 'By category' })).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('steered.png') });
});

test('a plan is shown as a checklist, and the record can be edited before it is saved', async ({ page }, info) => {
  await open(page, await newAccount());
  await ask(page, 'Do both');
  await expect(page.getByRole('list', { name: 'Plan' }).getByRole('listitem')).toHaveText([/Look at last month/, /Add the petrol/]);
  const card = page.getByRole('group', { name: 'Add this expense?' });
  await page.screenshot({ path: info.outputPath('plan.png') });
  await card.getByRole('button', { name: 'Edit' }).click();
  await card.getByLabel('Amount').fill('650');
  await card.getByLabel('Subcategory').click();
  await page.getByRole('option', { name: 'Car' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath('edit.png') });
  // A new category starts without a subcategory.
  await card.getByLabel('Category', { exact: true }).click();
  await page.getByRole('option', { name: 'Fruits' }).click();
  await expect(card.getByLabel('Subcategory')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(card).toHaveCount(0);
  await page.goto('/');
  await expect(page.getByText('₹650').first()).toBeVisible();
  await expect(page.getByText('Fruits').first()).toBeVisible();
});

test('one record of a list can be edited before all are saved', async ({ page }, info) => {
  await open(page, await newAccount());
  await ask(page, 'Add two');
  const card = page.getByRole('group', { name: 'Add these 2 records?' });
  await card.getByRole('button', { name: 'Edit' }).click();
  await card.getByRole('button', { name: /Eggs/ }).click();
  await card.getByLabel('Amount').fill('85');
  await page.screenshot({ path: info.outputPath('list.png') });
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(card).toHaveCount(0);
  await page.goto('/');
  await expect(page.getByText('₹85').first()).toBeVisible();
  await expect(page.getByText('₹50').first()).toBeVisible();
});

test('the chat goes on when the internet drops after an answer, and is stored once it is back', async ({ page, context }) => {
  const { uid } = await newAccount().then(async (account) => { await open(page, account); return account; });
  await expect(page.getByLabel('Your message')).toBeVisible(); // the page itself has arrived
  await context.setOffline(true); // the pretend model still answers, the database does not
  await ask(page, 'First');
  await expect(page.getByText('That is all.')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'New chat' })).toBeEnabled();
  await ask(page, 'Second');
  await expect(page.getByText('That is all.')).toHaveCount(2);
  await context.setOffline(false);
  const questions = async () => Object.values(await stored(uid, 'sessions') || {}).map((chat) => Object.values(chat.conversations || {}).filter(Boolean).map((c) => c.query));
  await expect.poll(questions, { timeout: 60000 }).toEqual([['First', 'Second']]);
});
