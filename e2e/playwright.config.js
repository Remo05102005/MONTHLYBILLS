const { defineConfig, devices } = require('@playwright/test');

// The person uses the app in India, on a phone. The test data is made with the same clock.
process.env.TZ = 'Asia/Kolkata';

module.exports = defineConfig({
  testMatch: '*.spec.js',
  timeout: 90 * 1000,
  expect: { timeout: 15 * 1000 },
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    actionTimeout: 15 * 1000,
    ...devices['Pixel 7'],
    baseURL: 'http://127.0.0.1:5000',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    screenshot: 'only-on-failure',
    launchOptions: {
      // Nothing outside this computer can be reached, so never the live database either.
      args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    },
  },
});
