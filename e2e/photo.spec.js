const { test, expect, signIn } = require('./helpers');
const { newAccount } = require('./data');

// A photo of a bill in the assistant's chat, with a pretend model that "reads" it.
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const BILL = `<body style="margin:0;width:3000px;height:4000px;background:#fff;font:120px sans-serif;padding:200px;box-sizing:border-box">
  <h1>Ratnadeep</h1><p>Vegetables 300.00</p><p>Rice 150.00</p><h2>Total 450.00</h2></body>`;

const start = async (page) => {
  const asked = [];
  let broken = false;
  await page.route('**/api/ai', async (route) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return; }
    if (broken) { await route.fulfill({ status: 502, headers: cors, json: { error: 'busy' } }); return; }
    const { contents } = route.request().postDataJSON();
    asked.push({ contents, size: route.request().postData().length });
    const { parts } = contents[contents.length - 1];
    const answer = parts.some((p) => p.inlineData)
      ? [{ functionCall: { name: 'add_transaction', args: { type: 'expense', amount: 450, category: 'Groceries', note: 'Ratnadeep', date: today() } } }]
      : [{ text: 'The bill of Ratnadeep is saved with ₹450 in Groceries. Is there anything else on it that you want to know?' }];
    await route.fulfill({ headers: cors, json: { content: { role: 'model', parts: answer }, finishReason: 'STOP', model: 'pretend' } });
  });
  const paper = await page.context().newPage();
  await paper.setViewportSize({ width: 3000, height: 4000 });
  await paper.setContent(BILL);
  const buffer = await paper.screenshot();
  await paper.close();
  await signIn(page, await newAccount());
  await page.goto('/subbarao/timeline');
  return { asked, bill: { name: 'bill.png', mimeType: 'image/png', buffer }, breakIt: (yes) => { broken = yes; } };
};

test('a photo of a bill becomes an expense after Save, and the photo is not kept', async ({ page }, info) => {
  const { asked, bill } = await start(page);
  await page.getByTestId('photo').setInputFiles(bill);
  await expect(page.getByRole('img', { name: 'Your photo' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('picked.png') });
  await page.getByRole('button', { name: 'Send' }).click();
  const card = page.getByRole('group', { name: 'Add this expense?' });
  await expect(card).toContainText('₹450');
  await page.waitForTimeout(600);
  await page.screenshot({ path: info.outputPath('question.png') });
  // What was sent is a real, smaller picture.
  const { data } = asked[0].contents[0].parts[0].inlineData;
  expect(asked[0].size).toBeLessThan(2_000_000);
  expect(await page.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, `data:image/jpeg;base64,${data}`)).toEqual([1162, 1549]);
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('The bill of Ratnadeep is saved')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.waitForTimeout(1000);
  await page.reload();
  await page.getByRole('button', { name: 'Past chats' }).click();
  await page.getByRole('button', { name: /^📷 Add what is on this photo/ }).click();
  await expect(page.getByText('The bill of Ratnadeep is saved')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Your photo' })).toHaveCount(0);
});

test('a file that is no picture is refused, and a failed question keeps its photo', async ({ page }) => {
  const { bill, breakIt } = await start(page);
  await page.getByTestId('photo').setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no picture') });
  await expect(page.getByText('This photo could not be opened')).toBeVisible();
  await page.getByTestId('photo').setInputFiles(bill);
  breakIt(true);
  await page.getByLabel('Your message').fill('Add this');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'busy' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove the photo' })).toBeVisible();
  await expect(page.getByLabel('Your message')).toHaveValue('Add this');
  breakIt(false);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('group', { name: 'Add this expense?' })).toBeVisible();
});

const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
for (const [name, userAgent, menu] of [['browser', PHONE, true], ['app', `${PHONE} AadhayavyayaApp/1.3`, false]]) {
  test.describe(`in the Android ${name}`, () => {
    test.use({ userAgent });
    test(menu ? 'the camera and the gallery are both offered' : 'the picker opens at once', async ({ page }) => {
      await start(page);
      const button = page.getByRole('button', { name: 'Add a photo' });
      for (const item of menu ? ['Take a photo', 'Choose a photo'] : [null]) {
        const chooser = page.waitForEvent('filechooser');
        await button.click();
        if (item) await page.getByRole('menuitem', { name: item }).click();
        const capture = await (await chooser).element().getAttribute('capture');
        expect(capture).toBe(item === 'Take a photo' ? 'environment' : null);
      }
    });
  });
}
