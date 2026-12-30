import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getStore } from '@netlify/blobs';

// The assistant's only way to Gemini. The key stays on this server and never reaches the browser.
// It answers signed-in users of the app only. It reads and writes no user data: the tools run in the app.
// It only counts how often each person asks, so that nobody uses up everybody's questions.
//
// Key: GEMINI_API_KEY in Netlify (never with REACT_APP_ in front, which would put it in the public site).
// On plans with Netlify's AI Gateway, Netlify sets both variables below by itself.

const PROJECT_ID = 'aadhyayavyaya';
const GOOGLE = 'https://generativelanguage.googleapis.com';
// Which models do which job, the first choice first. When one is retired, busy or used up, the next one answers.
// On Google's free plan the lite models allow many more questions a day, so the assistant runs on them.
// The "-latest" names always point to a current model, so that a retired one does not stop the assistant again.
const MODELS = {
  chat: ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-flash-latest'],
  // The stronger model did not answer at all in a try with a free key on 2026-12-30.
  // Put it first here only after it has answered reliably with the key in use.
  think: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-lite-latest'],
};
const LIST_AGE = 10 * 60 * 1000;
const MAX_BODY = 4_400_000; // a file is up to 4,000,000 of it (src/utils/attachment.js). Netlify itself takes 6 MB
const TIME_LIMIT = 50_000; // Netlify ends a function after 60 seconds
const DAY_LIMIT = 300; // answers of a model for one person a day; one question takes about 2 to 10
const STORE_LIMIT = 1500; // when the counter is slow or broken, the question goes through
const TRY_LIMIT = 20_000; // for one model: some take the question and never answer. A long answer takes several seconds
// How much a model thinks first. Left out, the lite models think as little as they can and answer in a few words.
const THINKING = { chat: 'low', think: 'medium' };
const TRY_LIMIT_FILE = 40_000; // reading a PDF, a voice note or a video takes longer than a question
const SILENT_FOR = 10 * 60 * 1000; // so long a model that did not answer is asked last

const headers = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  // The Android app asks from another address. The sign-in token is what protects this, not the address.
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const reply = (status, body) => new Response(body ? JSON.stringify(body) : null, { status, headers });

const verifyUser = async (request) => {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer /i, '');
  if (!token) throw new Error('no token');
  const app = getApps()[0] || initializeApp({ projectId: PROJECT_ID });
  return getAuth(app).verifyIdToken(token);
};

const inTime = (promise) => Promise.race([
  promise,
  new Promise((_, reject) => { setTimeout(() => reject(new Error('The counter is slow')), STORE_LIMIT); }),
]);

/** Counts one more answer for this person. False when the day (in India) is used up. */
const countOne = async (openStore, uid) => {
  try {
    const store = openStore();
    const day = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    const saved = await inTime(store.get(uid, { type: 'json' }));
    const count = saved?.day === day ? saved.count : 0;
    if (count >= DAY_LIMIT) return false;
    await inTime(store.setJSON(uid, { day, count: count + 1 }));
  } catch (error) {
    console.error('The counter did not work', error.message);
  }
  return true;
};
const usage = () => getStore({ name: 'ai-usage', consistency: 'strong' });

const codeFor = (status) => {
  if (status === 429) return 'busy';
  if (status === 401 || status === 403) return 'key_refused';
  if (status >= 500) return 'busy';
  return 'failed';
};

const baseOf = (env) => (env.GOOGLE_GEMINI_BASE_URL || GOOGLE).replace(/\/+$/, '');

/** The models that this key can use, and which of them do the work. It costs nothing at Google. */
const listModels = async (env, fetchGemini) => {
  try {
    const response = await fetchGemini(`${baseOf(env)}/v1beta/models?pageSize=1000`, {
      headers: { 'x-goog-api-key': env.GEMINI_API_KEY },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return { ready: true, error: codeFor(response.status) };
    const { models = [] } = await response.json();
    const names = models
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''));
    const pick = (job) => MODELS[job].find((name) => names.includes(name)) || null;
    return { ready: true, chat: pick('chat'), think: pick('think'), models: names };
  } catch (error) {
    return { ready: true, error: 'busy' };
  }
};

export const createHandler = ({ verify = verifyUser, env = process.env, fetchGemini = fetch, tryLimit = TRY_LIMIT, openStore = usage } = {}) => {
  let list = null;
  const silent = new Map(); // model: when it last gave no answer
  return async (request) => {
    if (request.method === 'OPTIONS') return reply(204);
    // Tells whether a key is set and, with ?models, what it can use. Nothing about the key itself.
    if (request.method === 'GET') {
      if (!env.GEMINI_API_KEY) return reply(200, { ready: false });
      if (!new URL(request.url).searchParams.has('models')) return reply(200, { ready: true });
      if (!list || Date.now() - list.at > LIST_AGE) list = { at: Date.now(), answer: await listModels(env, fetchGemini) };
      return reply(200, list.answer);
    }
    if (request.method !== 'POST') return reply(405, { error: 'failed' });

    let uid;
    try {
      ({ uid } = await verify(request));
    } catch (error) {
      return reply(401, { error: 'sign_in' });
    }
    if (!env.GEMINI_API_KEY) return reply(503, { error: 'no_key' });

    let body;
    let large = false;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY) return reply(413, { error: 'too_long' });
      large = text.length > 400_000;
      body = JSON.parse(text);
    } catch (error) {
      return reply(400, { error: 'failed' });
    }
    if (!body || !Array.isArray(body.contents) || !body.contents.length) return reply(400, { error: 'failed' });

    if (!(await countOne(openStore, uid))) return reply(429, { error: 'day_used' });

    const job = body.job === 'think' ? 'think' : 'chat';
    const payload = (thinking) => JSON.stringify({
      contents: body.contents,
      ...(body.systemInstruction && { systemInstruction: body.systemInstruction }),
      ...(body.tools && { tools: body.tools }),
      ...(body.toolConfig && { toolConfig: body.toolConfig }),
      generationConfig: { maxOutputTokens: 8192, ...(thinking && { thinkingConfig: { thinkingLevel: THINKING[job] } }) },
    });
    const base = baseOf(env);
    // One question stays with the model that began it, as far as possible: models sign their own steps.
    const wanted = MODELS[job];
    const rank = (name) => (Date.now() - (silent.get(name) ?? -Infinity) < SILENT_FOR ? 2 : name === body.model ? 0 : 1);
    const models = [...wanted].sort((a, b) => rank(a) - rank(b));
    const end = Date.now() + TIME_LIMIT;

    let code = 'busy';
    for (const model of models) {
      const left = end - Date.now();
      if (left < 1000) break;
      const signal = AbortSignal.timeout(Math.min(large ? Math.max(tryLimit, TRY_LIMIT_FILE) : tryLimit, left));
      try {
        const send = (thinking) => fetchGemini(`${base}/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
          body: payload(thinking),
          signal,
        });
        let response = await send(true);
        // A model that does not know this way of thinking still has to answer.
        if (response.status === 400) response = await send(false);
        if (response.ok) {
          const data = await response.json();
          silent.delete(model);
          const candidate = data.candidates?.[0];
          return reply(200, { content: candidate?.content || null, finishReason: candidate?.finishReason || null, model });
        }
        const problem = await response.json().catch(() => null);
        console.error('Gemini answered', model, response.status, problem?.error?.status, problem?.error?.message);
        code = codeFor(response.status);
        // The other model has its own limits, but the same key and the same request.
        if (![404, 429].includes(response.status) && response.status < 500) break;
      } catch (error) {
        console.error('Gemini did not answer', model, error.name);
        code = 'busy';
        if (signal.aborted) silent.set(model, Date.now());
      }
    }
    return reply(502, { error: code });
  };
};

export default createHandler();

export const config = {
  path: '/api/ai',
  rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
