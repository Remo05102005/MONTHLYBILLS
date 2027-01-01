// Run with: node --test netlify/backup.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import handler, { createHandler } from './functions/backup.mjs';
import { memoryStore } from './memoryStore.mjs';
import { isPath, putAt, valueAt } from './lib/copy.mjs';

console.error = () => {};
const DEVICE = 'phone00001';
const OTHER = 'phone00002';
const DAY = 24 * 3600 * 1000;
const expense = (amount) => ({ type: 'expense', category: 'Milk', amount });
const filled = () => ({
  displayName: 'Asha',
  transactions: {
    '11_2026': Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`n${n}`, expense(n)])),
    '12_2026': { a: expense(10), b: expense(20) },
  },
  todos: { t: { title: 'Pay' } },
  sessions: { s: { title: 'Chat' } },
  widgetTokens: { w1: 'then' },
});

/** A pretend main database, as Firebase answers over the web. */
const setUp = async (t) => {
  const world = { db: { users: { u1: filled(), u2: { displayName: 'Ravi' } } }, status: 200, time: Date.UTC(2027, 0, 1), calls: [] };
  const server = createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url, 'http://x');
    const path = decodeURIComponent(pathname).slice(1).replace(/\.json$/, '');
    world.calls.push(`${request.method} ${path}${searchParams.get('shallow') ? ' names' : ''}`);
    const send = (status, body) => { response.writeHead(status, { 'content-type': 'application/json' }); response.end(JSON.stringify(body)); };
    if (world.status !== 200) return send(world.status, { error: 'x' });
    const uid = searchParams.get('auth')?.replace('token-', '');
    if (!uid || (path.startsWith('users') && path.split('/')[1] !== uid)) return send(401, { error: 'Permission denied' });
    if (request.method !== 'GET') {
      let text = '';
      for await (const part of request) text += part;
      const body = JSON.parse(text);
      if (request.method === 'PUT') putAt(world.db, path, body);
      else Object.entries(body).forEach(([place, value]) => putAt(world.db, `${path}/${place}`, value));
      return send(200, body);
    }
    const value = valueAt(world.db, path);
    return send(200, searchParams.get('shallow') && value ? Object.fromEntries(Object.keys(value).map((key) => [key, true])) : value);
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  t.after(() => server.close());
  const store = memoryStore();
  const serve = createHandler({
    verify: async (request) => {
      const [, uid] = /^Bearer token-(\w+)$/.exec(request.headers.get('authorization')) || [];
      if (!uid) throw new Error('no');
      return { uid };
    },
    openStore: () => store,
    database: () => `http://127.0.0.1:${server.address().port}`,
    clock: () => world.time,
  });
  const ask = async (what, { uid = 'u1', token = `token-${uid}`, pass, ...body } = {}) => {
    const response = await serve(new Request('https://x/api/backup', {
      method: 'POST',
      headers: { ...(token && { authorization: `Bearer ${token}` }), ...(pass && { 'x-pass': pass }) },
      body: JSON.stringify({ do: what, device: DEVICE, ...body }),
    }));
    return { status: response.status, ...(await response.json()) };
  };
  return { world, store, ask };
};

test('without a sign-in, or with a made-up one, nobody gets anything', async () => {
  const fake = [{ alg: 'none' }, { aud: 'aadhyayavyaya', sub: 'u1' }].map((p) => Buffer.from(JSON.stringify(p)).toString('base64url')).join('.');
  const serve = createHandler({ openStore: () => memoryStore() });
  for (const authorization of ['', `Bearer ${fake}.`]) {
    const response = await serve(new Request('https://x/api/backup', { method: 'POST', headers: { authorization }, body: '{}' }));
    assert.equal(response.status, 401);
  }
  assert.equal((await handler(new Request('https://x/api/backup', { method: 'OPTIONS' }))).status, 204);
});

test('copies an account, and gives it back only to that person', async (t) => {
  const { ask, world } = await setUp(t);
  const first = await ask('check');
  assert.deepEqual([first.main, first.entries, first.copiedAt], ['ok', 9, world.time]);
  const { data } = await ask('copy');
  assert.deepEqual(data.transactions, filled().transactions);
  assert.equal(data.sessions, undefined);
  await ask('check', { uid: 'u2' });
  assert.deepEqual((await ask('copy', { uid: 'u2' })).data, { displayName: 'Ravi' });
});

test('follows changes by their names, and reads nothing else', async (t) => {
  const { ask, world } = await setUp(t);
  await ask('check');
  world.calls.length = 0;
  world.db.users.u1.transactions['12_2026'].c = expense(30);
  putAt(world.db, 'users/u1/trash/a', { from: 'transactions/12_2026/a', data: expense(10) });
  putAt(world.db, 'users/u1/transactions/12_2026/a', null);
  await ask('check', { paths: ['transactions/12_2026/c', 'transactions/12_2026/a', 'trash/a', '../u2', 'x/__proto__/y'] });
  assert.ok(!world.calls.includes('GET users/u1'));
  const { data, version } = await ask('copy');
  assert.deepEqual(Object.keys(data.transactions['12_2026']), ['b', 'c']);
  // Gone without the trash, and no other month has it: the copy keeps it.
  putAt(world.db, 'users/u1/transactions/12_2026/b', null);
  await ask('check', { paths: ['transactions/12_2026/b'] });
  assert.equal((await ask('copy')).data.transactions['12_2026'].b.amount, 20);
  const again = await ask('copy', { have: version });
  assert.equal(again.data, undefined);
});

test('two changes at the same moment are both in the copy', async (t) => {
  const { ask, world } = await setUp(t);
  await ask('check');
  const ids = [1, 2, 3, 4].map((n) => `x${n}`);
  ids.forEach((id) => { world.db.users.u1.todos[id] = { title: id }; });
  await Promise.all(ids.map((id) => ask('check', { paths: [`todos/${id}`] })));
  assert.deepEqual(Object.keys((await ask('copy')).data.todos).sort(), ['t', ...ids]);
});

test('an emptied or damaged main database never empties the copy, and gets everything back', async (t) => {
  const { ask, world, store } = await setUp(t);
  await ask('check');
  const everything = filled();
  for (const damage of [(u) => { delete world.db.users[u]; }, (u) => { delete world.db.users[u].transactions['11_2026']; }]) {
    damage('u1');
    world.time += 2 * DAY;
    const answer = await ask('check', { full: true });
    assert.equal(answer.main, 'damaged');
    assert.ok(answer.lost >= 6);
    assert.deepEqual((await ask('copy')).data.transactions['11_2026'], everything.transactions['11_2026']);
    putAt(world.db, 'users/u1/transactions/12_2026/new', expense(99)); // the main database's own stays
    const after = await ask('restore');
    assert.equal(after.main, 'ok');
    const { new: added, ...others } = world.db.users.u1.transactions['12_2026'];
    assert.equal(added.amount, 99);
    assert.deepEqual({ ...world.db.users.u1, transactions: { ...world.db.users.u1.transactions, '12_2026': others } }, everything);
    assert.equal(world.db.widgetOwners.w1, 'u1');
  }
  assert.ok([...store.saved.keys()].some((key) => key.startsWith('u1/days/2027-01-01')));
});

test('a list that is missing is noticed at the next look, without waiting for the daily copy', async (t) => {
  const { ask, world } = await setUp(t);
  await ask('check');
  delete world.db.users.u1.transactions;
  assert.equal((await ask('check')).main, 'damaged');
});

test('deletes of the app itself are no damage', async (t) => {
  const { ask, world } = await setUp(t);
  await ask('check');
  const user = world.db.users.u1;
  user.trash = Object.fromEntries(Object.entries(user.transactions['11_2026']).map(([id, data]) => [id, { from: `transactions/11_2026/${id}`, data }]));
  delete user.transactions['11_2026'];
  const answer = await ask('check', { full: true });
  assert.deepEqual([answer.main, answer.entries], ['ok', 3]);
});

test('entries that were removed on purpose: the copy follows, and the one before is kept', async (t) => {
  const { ask, world, store } = await setUp(t);
  await ask('check');
  world.db.users.u1 = { displayName: 'Asha' };
  assert.equal((await ask('check')).main, 'damaged');
  const answer = await ask('accept');
  assert.deepEqual([answer.main, answer.entries], ['ok', 0]);
  assert.ok([...store.saved.keys()].some((key) => key.startsWith('u1/before/')));
});

test('a dead main database: the copy answers, and holds what phones save meanwhile', async (t) => {
  const { ask, world } = await setUp(t);
  const { pass } = await ask('check');
  for (const status of [404, 423, 500, 401]) {
    world.status = status;
    const answer = await ask('copy');
    assert.equal(answer.main, 'down');
    assert.equal(answer.data.transactions['12_2026'].a.amount, 10);
  }
  world.status = 404;
  const add = { 'transactions/01_2027/z': { from: [null], to: expense(5), mark: '100-1' } };
  const edit = { 'transactions/01_2027/z': { from: [expense(5)], to: expense(7), mark: '200-1' }, 'todos/t': { from: [{ title: 'Pay' }], to: null, also: { 'trash/t': { from: 'todos/t' } }, mark: '201-2' } };
  await ask('keep', { waiting: add });
  // The other phone cannot sign in any more, and uses its pass.
  const other = await ask('copy', { token: null, pass, device: OTHER, waiting: edit });
  assert.equal(other.data.transactions['01_2027'].z.amount, 7);
  assert.equal(other.data.todos, undefined);
  assert.equal(other.waiting.length, 2);
  // Nothing changed for good in the copy itself, and what has arrived is not offered again.
  world.status = 200;
  const back = await ask('check');
  assert.deepEqual([back.main, back.waiting.length], ['ok', 2]);
  await ask('sent', { sent: { [DEVICE]: ['100-1'], [OTHER]: ['200-1'] } });
  const last = await ask('check');
  assert.deepEqual(last.waiting.map(({ device, list }) => [device, Object.keys(list)]), [[OTHER, ['todos/t']]]);
});

test('a pass opens nothing while Firebase works, and nothing when it is changed or old', async (t) => {
  const { ask, world } = await setUp(t);
  const { pass } = await ask('check');
  const useIt = (its) => ask('copy', { token: null, pass: its }).then(({ status }) => status);
  assert.equal(await useIt(pass), 401);
  world.status = 503;
  assert.equal(await useIt(pass), 200);
  assert.equal(await useIt(pass.replace('u1', 'u2')), 401);
  assert.equal(await useIt(null), 401);
  world.time += 61 * DAY;
  assert.equal(await useIt(pass), 401);
});

test('paths of the database only', () => {
  ['todos/a', 'customSubcategories/Food & Drink/50% off?'].forEach((path) => assert.ok(isPath(path), path));
  ['', 'a//b', '/a', '../x', 'a/__proto__', 'a.b', 'a\nb', null].forEach((path) => assert.ok(!isPath(path), String(path)));
});
