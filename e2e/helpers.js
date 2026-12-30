const { test: base, expect } = require('@playwright/test');

exports.expect = expect;

// A test fails when any script on the page crashes, also when the screen still looks fine.
exports.test = base.extend({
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

const shown = exports.shown = async (page) => {
  await expect.poll(() => page.locator('body').innerText().then((text) => text.trim().length), { message: 'the page is empty' }).toBeGreaterThan(20);
  await expect(page.getByRole('progressbar', { name: 'Loading' })).toHaveCount(0);
  await expect(page.getByText('This page could not be shown')).toHaveCount(0);
};

exports.signIn = async (page, { email, password }) => {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL('/');
  await shown(page);
};
