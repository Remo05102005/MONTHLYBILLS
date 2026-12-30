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
const memory = (saved = new Map()) => () => ({ get: async (key) => saved.get(key) ?? null, setJSON: async (key, value) => { saved.set(key, value); } });
const make = (g, env = { GEMINI_API_KEY: 'k3y' }) => createHandler({ verify: async () => ({ uid: 'u1' }), openStore: memory(), env, fetchGemini: g?.fetchGemini });
const read = async (response) => [response.status, await response.json()];
const good = [200, { candidates: [{ content: { role: 'model', parts: [{ text: 'hello' }] }, finishReason: 'STOP' }] }];
console.error = () => {};
// Time limits do not keep Node running by themselves; a real connection does.
const never = (url, { signal }) => new Promise((_, reject) => {
  const open = setInterval(() => {}, 1000);
  signal.addEventListener('abort', () => { clearInterval(open); reject(signal.reason); });
});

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
  assert.match(g.seen[0].url, /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.5-flash-lite:generateContent$/);
});

test('asks for some thinking, and goes on without it when a model does not know it', async () => {
  const sent = (g) => g.seen.map((s) => JSON.parse(s.options.body).generationConfig.thinkingConfig?.thinkingLevel);
  const g = google([400, {}], good);
  assert.equal((await make(g)(post(ask))).status, 200);
  assert.deepEqual(sent(g), ['low', undefined]);
  const helper = google(good);
  await make(helper)(post({ ...ask, job: 'think' }));
  assert.deepEqual(sent(helper), ['medium']);
  const wrong = google([400, {}], [400, {}]);
  assert.deepEqual(await read(await make(wrong)(post(ask))), [502, { error: 'failed' }]);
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
    assert.match(g.seen[1].url, /flash-lite-latest/); // the second choice
  }
});

test('a begun question stays with its model, and no other model can be asked for', async () => {
  const urls = [];
  for (const extra of [{ job: 'think' }, { job: 'chat', model: 'gemini-3.8-flash' }, { model: '../../secret' }, { job: 'constructor' }]) {
    const g = google(good);
    await make(g)(post({ ...ask, ...extra }));
    urls.push(g.seen[0].url.match(/models\/(.*):/)[1]);
  }
  assert.deepEqual(urls, ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite']);
});

test('tells which models the key can use, asks Google once, and tells when the key is refused', async () => {
  const model = (name, ...methods) => ({ name: `models/${name}`, supportedGenerationMethods: methods });
  const g = google([200, { models: [model('gemini-3.8-flash', 'generateContent'), model('gemini-flash-lite-latest', 'generateContent'), model('some-embedding', 'embedContent')] }]);
  const handle = make(g);
  const expected = [200, { ready: true, chat: 'gemini-flash-lite-latest', think: 'gemini-3.8-flash', models: ['gemini-3.8-flash', 'gemini-flash-lite-latest'] }];
  assert.deepEqual(await read(await handle(new Request('https://x/api/ai?models'))), expected);
  assert.deepEqual(await read(await handle(new Request('https://x/api/ai?models'))), expected);
  assert.equal(g.seen.length, 1);
  assert.deepEqual(await read(await make(google([403, {}]))(new Request('https://x/api/ai?models'))), [200, { ready: true, error: 'key_refused' }]);
});

test('a model that never answers is left quickly, and asked last after that', async () => {
  const asked = [];
  const fetchGemini = (url, { signal }) => {
    const model = url.match(/models\/(.*):/)[1];
    asked.push(model);
    if (model !== 'gemini-3.8-flash') return Promise.resolve(new Response(JSON.stringify(good[1])));
    return never(url, { signal });
  };
  const handle = createHandler({ verify: async () => ({ uid: 'u1' }), openStore: memory(), env: { GEMINI_API_KEY: 'k' }, fetchGemini, tryLimit: 30 });
  for (const job of ['chat', 'think']) {
    const [status, body] = await read(await handle(post({ ...ask, job, model: 'gemini-3.8-flash' })));
    assert.equal(status, 200);
    assert.equal(body.model, 'gemini-3.5-flash-lite');
  }
  assert.deepEqual(asked, ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite']);
});

test('when no model answers, it says so instead of hanging', async () => {
  const handle = createHandler({ verify: async () => ({ uid: 'u1' }), openStore: memory(), env: { GEMINI_API_KEY: 'k' }, fetchGemini: never, tryLimit: 10 });
  assert.deepEqual(await read(await handle(post(ask))), [502, { error: 'busy' }]);
});

test('each person has 300 answers a day, and a broken counter stops nobody', async () => {
  const saved = new Map();
  const asking = (uid, openStore = memory(saved)) => createHandler({ verify: async () => ({ uid }), openStore, env: { GEMINI_API_KEY: 'k' }, fetchGemini: google(good).fetchGemini })(post(ask));
  assert.equal((await asking('u1')).status, 200);
  assert.equal(saved.get('u1').count, 1);
  saved.set('u1', { ...saved.get('u1'), count: 300 });
  assert.deepEqual(await read(await asking('u1')), [429, { error: 'day_used' }]);
  assert.equal((await asking('u2')).status, 200);
  saved.set('u1', { day: '2020-01-01', count: 100 });
  assert.equal((await asking('u1')).status, 200);
  assert.equal(saved.get('u1').count, 1);
  assert.equal((await asking('u3', () => { throw new Error('no store'); })).status, 200);
  assert.equal((await asking('u3', () => ({ get: () => new Promise(() => {}) }))).status, 200);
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
  assert.equal((await make()(post('x'.repeat(4_400_001)))).status, 413);
});
