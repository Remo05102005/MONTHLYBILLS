// Run with: node --test netlify/ai.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { createHandler } from './functions/ai.mjs';

const post = (body, headers = {}) => new Request('https://x/api/ai', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const ask = { contents: [{ role: 'user', parts: [{ text: 'hi' }] }] };
const google = (...answers) => {
  const seen = [];
  const fetchGemini = async (url, options) => { seen.push({ url, options }); const [status, body] = answers.shift(); return new Response(JSON.stringify(body), { status }); };
  return { seen, fetchGemini };
};
const make = (g, env = { GEMINI_API_KEY: 'k3y' }) => createHandler({ verify: async () => {}, env, fetchGemini: g?.fetchGemini });
const read = async (response) => [response.status, await response.json()];
const good = [200, { candidates: [{ content: { role: 'model', parts: [{ text: 'hello' }] }, finishReason: 'STOP' }] }];
console.error = () => {};

test('without a sign-in, or with a made-up one, nobody gets an answer', async () => {
  assert.deepEqual(await read(await handler(post(ask))), [401, { error: 'sign_in' }]);
  const fake = [{ alg: 'none' }, { aud: 'aadhyayavyaya', sub: 'x' }].map((p) => Buffer.from(JSON.stringify(p)).toString('base64url')).join('.');
  assert.deepEqual(await read(await handler(post(ask, { authorization: `Bearer ${fake}.` }))), [401, { error: 'sign_in' }]);
});

test('passes the question on, and the key only to Google', async () => {
  const g = google(good);
  const [status, body] = await read(await make(g)(post(ask)));
  assert.equal(status, 200);
  assert.equal(body.content.parts[0].text, 'hello');
  assert.ok(!JSON.stringify(body).includes('k3y'));
  assert.equal(g.seen[0].options.headers['x-goog-api-key'], 'k3y');
  assert.match(g.seen[0].url, /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-flash-latest:generateContent$/);
});

test('uses the address of Netlify when Netlify gives the key', async () => {
  const g = google(good);
  await make(g, { GEMINI_API_KEY: 'k', GOOGLE_GEMINI_BASE_URL: 'https://gateway.test/' })(post(ask));
  assert.match(g.seen[0].url, /^https:\/\/gateway\.test\/v1beta\//);
});

test('a busy or retired model is replaced by the second one', async () => {
  for (const status of [404, 429, 503]) {
    const g = google([status, {}], good);
    assert.equal((await make(g)(post(ask))).status, 200);
    assert.match(g.seen[1].url, /flash-lite-latest/);
  }
});

test('a refused key is told as such, once', async () => {
  const g = google([403, { error: { status: 'PERMISSION_DENIED' } }]);
  assert.deepEqual(await read(await make(g)(post(ask))), [502, { error: 'key_refused' }]);
  assert.equal(g.seen.length, 1);
});

test('no key, no question, and too much', async () => {
  assert.deepEqual(await read(await make(null, {})(post(ask))), [503, { error: 'no_key' }]);
  assert.deepEqual(await read(await make(null, {})(new Request('https://x/api/ai'))), [200, { ready: false }]);
  assert.equal((await make()(post('{'))).status, 400);
  assert.equal((await make()(post({ contents: [] }))).status, 400);
  assert.equal((await make()(post('x'.repeat(400_001)))).status, 413);
});
