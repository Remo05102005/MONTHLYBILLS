import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

// The assistant's only way to Gemini. The key stays on this server and never reaches the browser.
// It answers signed-in users of the app only. It reads and writes no user data: the tools run in the app.
//
// Key: GEMINI_API_KEY in Netlify (never with REACT_APP_ in front, which would put it in the public site).
// On plans with Netlify's AI Gateway, Netlify sets both variables below by itself.

const PROJECT_ID = 'aadhyayavyaya';
const GOOGLE = 'https://generativelanguage.googleapis.com';
// Names that always point to a current model, so that a retired model does not stop the assistant again.
const MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
const MAX_BODY = 400_000;
const TIME_LIMIT = 50_000; // Netlify ends a function after 60 seconds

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

const codeFor = (status) => {
  if (status === 429) return 'busy';
  if (status === 401 || status === 403) return 'key_refused';
  if (status >= 500) return 'busy';
  return 'failed';
};

export const createHandler = ({ verify = verifyUser, env = process.env, fetchGemini = fetch } = {}) => async (request) => {
  if (request.method === 'OPTIONS') return reply(204);
  // Tells whether a key is set, and nothing about it.
  if (request.method === 'GET') return reply(200, { ready: Boolean(env.GEMINI_API_KEY) });
  if (request.method !== 'POST') return reply(405, { error: 'failed' });

  try {
    await verify(request);
  } catch (error) {
    return reply(401, { error: 'sign_in' });
  }
  if (!env.GEMINI_API_KEY) return reply(503, { error: 'no_key' });

  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return reply(413, { error: 'too_long' });
    body = JSON.parse(text);
  } catch (error) {
    return reply(400, { error: 'failed' });
  }
  if (!body || !Array.isArray(body.contents) || !body.contents.length) return reply(400, { error: 'failed' });

  const payload = JSON.stringify({
    contents: body.contents,
    ...(body.systemInstruction && { systemInstruction: body.systemInstruction }),
    ...(body.tools && { tools: body.tools }),
    ...(body.toolConfig && { toolConfig: body.toolConfig }),
    generationConfig: { maxOutputTokens: 8192 },
  });
  const base = (env.GOOGLE_GEMINI_BASE_URL || GOOGLE).replace(/\/+$/, '');
  const signal = AbortSignal.timeout(TIME_LIMIT);

  let code = 'busy';
  for (const model of MODELS) {
    try {
      const response = await fetchGemini(`${base}/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body: payload,
        signal,
      });
      if (response.ok) {
        const data = await response.json();
        const candidate = data.candidates?.[0];
        return reply(200, { content: candidate?.content || null, finishReason: candidate?.finishReason || null });
      }
      const problem = await response.json().catch(() => null);
      console.error('Gemini answered', model, response.status, problem?.error?.status, problem?.error?.message);
      code = codeFor(response.status);
      // The other model has its own limits, but the same key and the same request.
      if (![404, 429].includes(response.status) && response.status < 500) break;
    } catch (error) {
      console.error('Gemini did not answer', model, error.name);
      code = 'busy';
      if (signal.aborted) break;
    }
  }
  return reply(502, { error: code });
};

export default createHandler();

export const config = {
  path: '/api/ai',
  rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
