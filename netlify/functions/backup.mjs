import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { getStore } from '@netlify/blobs';
import { DATABASE, tokenOf, verifyUser } from '../lib/firebase.mjs';
import { countRecords, follow, isDamaged, isPath, lostFrom, missesList, missingIn, withChanges } from '../lib/copy.mjs';

// The backup database: a second copy of each account in Netlify's storage, which does not depend on Firebase.
// The phone only says "look now". This server then reads the main database itself, with that person's own sign-in, so
// it can never read or show anybody else's data. How it all works: docs/backup.md
//
//   {uid}/now               the copy: { at, fullAt, data }
//   {uid}/days/{date}       the first whole copy of each day. Never changed or removed
//   {uid}/before/{time}     the copy before the person said that missing entries were deleted on purpose
//   {uid}/waiting/{device}  what a phone saved while the main database was away
//   {uid}/sent/{device}-{time}  the same, after it arrived in the main database
//   keys/pass               signs the passes. Made by this server itself
//   status                  when the last whole copy was made, of any account

const HOUR = 3600 * 1000;
const WHOLE_EVERY = 20 * HOUR;
const PASS_DAYS = 60;
const PING_LIMIT = 4000;
const READ_LIMIT = 25_000;
const MOST_PATHS = 60; // more changes than this, and the whole account is read at once
const MAX_BODY = 4_400_000;
const NOT_SHOWN = ['sessions', 'appErrors', 'widgetTokens']; // kept, but the app does not need them to go on

const headers = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  // As in ai.mjs: the sign-in protects this, not the address.
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, x-pass',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const reply = (status, body) => new Response(body ? JSON.stringify(body) : null, { status, headers });

const pack = (value) => { const zipped = gzipSync(JSON.stringify(value)); return zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength); };
const unpack = (buffer) => JSON.parse(gunzipSync(Buffer.from(buffer)).toString());

/** The main database does not answer, or refuses a person who is signed in. */
class Away extends Error {}

const openMain = (base, token) => {
  const call = async (path, { query = '', limit = READ_LIMIT, ...options } = {}) => {
    const address = new URL(base);
    address.pathname = `/${path.split('/').map(encodeURIComponent).join('/')}.json`;
    new URLSearchParams(query).forEach((value, name) => address.searchParams.set(name, value));
    if (token) address.searchParams.set('auth', token);
    let response;
    try {
      response = await fetch(address, { ...options, signal: AbortSignal.timeout(limit) });
      if (response.ok) return await response.json();
    } catch (error) {
      throw new Away(error.name);
    }
    throw Object.assign(new Away(`status ${response.status}`), { status: response.status });
  };
  return { call, read: (path) => call(path), names: (path) => call(path, { query: 'shallow=true', limit: PING_LIMIT }) };
};

/** Two tries, so that one lost answer does not look like a dead database. */
const twice = async (work) => {
  try { return await work(); } catch (error) {
    if (!(error instanceof Away)) throw error;
    await new Promise((resolve) => { setTimeout(resolve, 700); });
    return work();
  }
};

const openCopies = (store, uid) => {
  const get = async (key) => {
    const found = await store.getWithMetadata(`${uid}/${key}`, { type: 'arrayBuffer' });
    return found ? { ...unpack(found.data), etag: found.etag } : null;
  };
  const put = (key, value, condition) => store.set(`${uid}/${key}`, pack(value), condition);
  /** Writes the copy only if nobody else did meanwhile. */
  const putNow = async (copy, etag) => (await put('now', copy, etag ? { onlyIfMatch: etag } : { onlyIfNew: true })).modified;
  const waiting = async () => {
    const { blobs } = await store.list({ prefix: `${uid}/waiting/` });
    const lists = await Promise.all(blobs.map(async ({ key }) => {
      const device = key.split('/').pop();
      const found = await get(`waiting/${device}`);
      return { device, list: found?.list || {} };
    }));
    return lists.filter(({ list }) => Object.keys(list).length);
  };
  return { get, put, putNow, waiting };
};

const DEVICE = /^[a-z0-9]{8,40}$/;
const isChange = ([path, change]) => isPath(path) && !!change && Array.isArray(change.from) && typeof change.mark === 'string'
  && Object.keys(change.also || {}).every(isPath);

// ---- The pass: lets a known phone reach its copy when Firebase cannot even sign people in any more ----

const passKey = async (store) => {
  const saved = await store.get('keys/pass');
  if (saved) return saved;
  const made = randomBytes(32).toString('hex');
  const { modified } = await store.set('keys/pass', made, { onlyIfNew: true });
  return modified ? made : store.get('keys/pass');
};
const sign = (key, text) => createHmac('sha256', key).update(text).digest('hex');
const makePass = async (store, uid, now) => {
  const text = `${uid}.${now + PASS_DAYS * 24 * HOUR}`;
  return `${text}.${sign(await passKey(store), text)}`;
};
const readPass = async (store, pass, now) => {
  const [uid, end, signature, ...rest] = String(pass || '').split('.');
  if (!uid || !signature || rest.length || !(Number(end) > now)) return null;
  const expected = Buffer.from(sign(await passKey(store), `${uid}.${end}`));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given) ? uid : null;
};

/** Another deploy than the live site, such as a preview, has a storage of its own. */
const openLive = (context) => {
  const where = context?.deploy?.context || 'production';
  return getStore({ name: where === 'production' ? 'backup' : 'backup-try', consistency: 'strong' });
};

export const createHandler = ({ verify = verifyUser, openStore = openLive, database = () => DATABASE, clock = Date.now } = {}) => {
  /** Reads the whole account and makes it the copy. `isAccepted`: the person has confirmed what is missing. */
  const copyWhole = async (main, copies, store, uid, isAccepted = false) => {
    for (let i = 0; i < 4; i += 1) {
      const old = await copies.get('now');
      const data = (await main.read(`users/${uid}`)) || {};
      if (old && !isAccepted && isDamaged(old.data, Object.keys(data).length ? data : null)) return { damaged: true, copy: old, data };
      const now = clock();
      if (old && isAccepted) await copies.put(`before/${now}`, { at: old.at, fullAt: old.fullAt, data: old.data });
      const copy = { at: now, fullAt: now, data };
      if (await copies.putNow(copy, old?.etag)) {
        await copies.put(`days/${new Date(now + 5.5 * HOUR).toISOString().slice(0, 10)}`, copy, { onlyIfNew: true });
        await store.setJSON('status', { lastCopyAt: now });
        return { copy };
      }
    }
    throw new Error('The copy is always being changed');
  };

  const copyChanges = async (main, copies, uid, paths) => {
    const values = Object.fromEntries(await Promise.all(paths.map(async (path) => [path, await main.read(`users/${uid}/${path}`)])));
    for (let i = 0; i < 6; i += 1) {
      const { etag, ...old } = await copies.get('now');
      const copy = { ...old, at: clock(), data: follow(old.data, values) };
      if (await copies.putNow(copy, etag)) return copy;
    }
    throw new Error('The copy is always being changed');
  };

  const check = async (main, copies, store, uid, { paths, full }) => {
    const [names, months, copy] = await Promise.all([
      twice(() => main.names(`users/${uid}`)), twice(() => main.names(`users/${uid}/transactions`)), copies.get('now'),
    ]);
    const isWhole = !copy || full || paths.length > MOST_PATHS || clock() - copy.fullAt > WHOLE_EVERY || missesList(copy.data, names, months);
    if (isWhole) return copyWhole(main, copies, store, uid);
    return { copy: paths.length ? await copyChanges(main, copies, uid, paths) : copy };
  };

  /** Puts back what the main database has lost. What it has is not touched. */
  const restore = async (main, copies, uid) => {
    const { data } = await copies.get('now');
    const missing = Object.entries(missingIn(await main.read(`users/${uid}`), data));
    for (let i = 0; i < missing.length; i += 200) {
      await main.call(`users/${uid}`, { method: 'PATCH', body: JSON.stringify(Object.fromEntries(missing.slice(i, i + 200))) });
    }
    // Without this record the phone widgets could not save any more. The app then sends their categories.
    await Promise.all(Object.keys(data.widgetTokens || {}).filter(isPath).map((token) => (
      main.call(`widgetOwners/${token}`, { method: 'PUT', body: JSON.stringify(uid) }).catch(() => {}))));
    return missing.length;
  };

  const answer = async (request, context) => {
    if (request.method === 'OPTIONS') return reply(204);
    const store = openStore(context);
    // For everybody: that this works, and when it last did. Nothing about anyone.
    if (request.method === 'GET') return reply(200, { ready: true, lastCopyAt: (await store.get('status', { type: 'json' }))?.lastCopyAt || null });
    if (request.method !== 'POST') return reply(405, { error: 'failed' });

    let token = tokenOf(request);
    let uid = null;
    if (token) try { ({ uid } = await verify(request)); } catch { token = ''; }
    const main = openMain(database(), token);
    if (!uid) {
      uid = await readPass(store, request.headers.get('x-pass'), clock());
      // The pass opens nothing while Firebase can ask for a real sign-in. An unknown person is refused with 401.
      const isAlive = !uid || await twice(() => main.names('users')).then(() => true, (error) => error.status === 401 || error.status === 403);
      if (isAlive) return reply(401, { error: 'sign_in' });
    }

    let body;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY) return reply(413, { error: 'too_long' });
      body = JSON.parse(text);
      if (!DEVICE.test(body.device) || !['check', 'copy', 'keep', 'sent', 'restore', 'accept'].includes(body.do)) throw new Error('unknown');
      if (body.waiting && !Object.entries(body.waiting).every(isChange)) throw new Error('unknown');
    } catch {
      return reply(400, { error: 'failed' });
    }
    const copies = openCopies(store, uid);
    const now = clock();

    // What the phone could not send to the main database. An empty list does not remove a full one: "sent" does.
    if (['copy', 'keep'].includes(body.do) && body.waiting && Object.keys(body.waiting).length) {
      const old = await copies.get(`waiting/${body.device}`);
      await copies.put(`waiting/${body.device}`, { at: now, list: { ...old?.list, ...body.waiting } });
    }
    if (body.do === 'keep') return reply(200, { kept: true });

    if (body.do === 'sent') {
      for (const [device, marks] of Object.entries(body.sent || {})) {
        if (!DEVICE.test(device) || !Array.isArray(marks)) continue;
        const { list = {} } = (await copies.get(`waiting/${device}`)) || {};
        const isSent = ([, { mark }]) => marks.includes(mark);
        const gone = Object.entries(list).filter(isSent);
        if (!gone.length) continue;
        await copies.put(`sent/${device}-${now}`, { at: now, list: Object.fromEntries(gone) });
        await copies.put(`waiting/${device}`, { at: now, list: Object.fromEntries(Object.entries(list).filter((entry) => !isSent(entry))) });
      }
      return reply(200, { done: true });
    }

    let state = 'ok';
    let found = {};
    try {
      if (!token) throw new Away('no sign-in');
      if (body.do === 'restore') await restore(main, copies, uid);
      if (body.do === 'accept' || body.do === 'restore') found = await copyWhole(main, copies, store, uid, body.do === 'accept');
      else found = await check(main, copies, store, uid, { paths: [...new Set(Array.isArray(body.paths) ? body.paths.filter(isPath) : [])], full: body.full === true });
      if (found.damaged) state = 'damaged';
    } catch (error) {
      if (!(error instanceof Away)) throw error;
      state = 'down';
      found = { copy: await copies.get('now') };
    }
    const waiting = await copies.waiting();
    const result = {
      main: state,
      copiedAt: found.copy?.at ?? null,
      entries: found.copy ? countRecords(found.copy.data) : 0,
      ...(state === 'damaged' && { lost: lostFrom(found.copy.data, found.data).length }),
      ...(state === 'ok' && { pass: await makePass(store, uid, now) }),
      ...(waiting.length && { waiting }),
    };
    if (body.do === 'copy' && found.copy) {
      const data = withChanges(found.copy.data, waiting.map(({ list }) => list));
      NOT_SHOWN.forEach((name) => { delete data[name]; });
      result.version = createHash('sha1').update(JSON.stringify(data)).digest('hex');
      if (result.version !== body.have) result.data = data;
    }
    return reply(200, result);
  };

  return async (request, context) => {
    try {
      return await answer(request, context);
    } catch (error) {
      // Only the kind of error: its words could hold a token or somebody's data.
      console.error('The backup failed:', error?.name, error?.status || '');
      return reply(500, { error: 'failed' });
    }
  };
};

export default createHandler();

export const config = {
  path: '/api/backup',
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
