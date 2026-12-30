const fs = require('fs');
const http = require('http');
const path = require('path');
const { test, expect } = require('@playwright/test');

// A small website of its own, so that versions can go live, disappear and break in the middle.
const worker = fs.readFileSync(path.join(__dirname, '../public/sw.js'));
const html = (n) => `<!DOCTYPE html><div id="root"></div><script src="/static/js/main.${n}.js"></script>`;

const website = async () => {
  const state = { version: 1, delay: 0, broken: false };
  const server = http.createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://x');
    const send = (type, body, status = 200) => { response.writeHead(status, { 'content-type': type }); response.end(body); };
    if (pathname === '/sw.js') return send('text/javascript', state.off || worker);
    if (pathname === '/asset-manifest.json') return send('application/json', JSON.stringify({ files: { 'main.js': `/static/js/main.${state.version}.js` } }));
    if (pathname === `/static/js/main.${state.version}.js` && !state.broken) return send('text/javascript', `document.getElementById('root').textContent = 'version ${state.version}'`);
    await new Promise((resolve) => { setTimeout(resolve, state.delay); });
    return send('text/html; charset=utf-8', html(state.version)); // as on Netlify, also for files that are gone
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const address = `http://127.0.0.1:${server.address().port}`;
  const stop = () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
  return { state, address, stop };
};

const files = (page) => page.evaluate(async () => {
  const cache = await caches.open('app');
  const saved = await cache.match('/');
  return { page: saved ? (await saved.text()).match(/main\.(\d)/)[1] : null, files: (await cache.keys()).map((r) => new URL(r.url).pathname).filter((p) => p.startsWith('/static')).sort() };
});

let site;
test.beforeEach(async ({ page }) => {
  site = await website();
  await page.goto(site.address);
  await page.evaluate(() => navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(() => navigator.serviceWorker.ready).then(() => {}));
  await expect.poll(() => files(page)).toEqual({ page: '1', files: ['/static/js/main.1.js'] });
});
test.afterEach(() => site.stop().catch(() => {}));

test('a new version shows at the next start, and old files go away after one more', async ({ page }) => {
  site.state.version = 2;
  await page.goto(`${site.address}/todo`);
  await expect(page.locator('#root')).toHaveText('version 2');
  await expect.poll(() => files(page)).toEqual({ page: '2', files: ['/static/js/main.1.js', '/static/js/main.2.js'] });
  site.state.version = 3;
  await page.goto(site.address);
  await expect(page.locator('#root')).toHaveText('version 3');
  await expect.poll(() => files(page)).toEqual({ page: '3', files: ['/static/js/main.2.js', '/static/js/main.3.js'] });
});

test('it opens with the website gone, on every address', async ({ page }) => {
  await site.stop();
  await page.goto(`${site.address}/weight`);
  await expect(page.locator('#root')).toHaveText('version 1');
});

test('on weak internet the saved version shows, and the new one at the next start', async ({ page }) => {
  Object.assign(site.state, { version: 2, delay: 7000 });
  await page.goto(site.address);
  await expect(page.locator('#root')).toHaveText('version 1');
  await expect.poll(() => files(page), { timeout: 15000 }).toMatchObject({ page: '2' });
  site.state.delay = 0;
  await page.goto(site.address);
  await expect(page.locator('#root')).toHaveText('version 2');
});

test('a version that did not arrive whole is not kept', async ({ page }) => {
  Object.assign(site.state, { version: 2, broken: true });
  await page.goto(site.address);
  await page.waitForTimeout(1000);
  expect(await files(page)).toEqual({ page: '1', files: ['/static/js/main.1.js'] });
  await site.stop();
  await page.goto(site.address);
  await expect(page.locator('#root')).toHaveText('version 1');
});

test('the off switch in public/sw.js works', async ({ page }) => {
  const lines = String(worker).split('*/')[0].split('\n').filter((line) => line.startsWith(' *   ')).map((line) => line.slice(3));
  site.state.off = lines.join('\n');
  await page.goto(site.address);
  await expect.poll(async () => {
    await page.goto(site.address);
    return page.evaluate(async () => ({ caches: await caches.keys(), workers: (await navigator.serviceWorker.getRegistrations()).length }));
  }).toEqual({ caches: [], workers: 0 });
});
