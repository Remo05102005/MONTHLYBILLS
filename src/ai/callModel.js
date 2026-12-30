import { auth } from '../firebase/config';

const SITE = 'https://aadhayavyaya.netlify.app';

// The website asks its own server. Anywhere else, such as inside the Android app, there is none nearby.
const address = () => {
  const { protocol, hostname } = window.location;
  const own = protocol.startsWith('http') && (hostname === 'localhost' || hostname.endsWith('.netlify.app'));
  return `${own ? '' : SITE}/api/ai`;
};

const MESSAGES = {
  sign_in: 'Please sign in again, then ask once more.',
  no_key: 'The assistant is not set up yet: its AI key is missing on the server.',
  key_refused: 'Google refused the AI key of this app, so the assistant cannot answer until the key is replaced.',
  busy: 'The AI service is busy or its limit is used up. Please try again in a few minutes.',
  day_used: 'You have used today\'s questions. Try again tomorrow.',
  too_long: 'This chat has become too long. Please start a new chat.',
  offline: 'No answer. Check your internet and try again.',
  unfinished: 'I could not finish this one. Please ask again, or ask it in smaller parts.',
  failed: 'That did not work. Please try again.',
};

export class AiError extends Error {
  constructor(code) {
    super(MESSAGES[code] || MESSAGES.failed);
    this.name = 'AiError';
    this.code = code;
  }
}

/** One question to the model through our server. Returns { content, finishReason }. */
export default async function callModel(request, signal) {
  if (!auth.currentUser) throw new AiError('sign_in');
  let response;
  try {
    const token = await auth.currentUser.getIdToken();
    response = await fetch(address(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(request),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new AiError('offline');
  }
  // A 429 can also come from Netlify itself, without our JSON.
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new AiError(data?.error || (response.status === 429 ? 'busy' : 'failed'));
  if (!data) throw new AiError('failed');
  return data;
}
