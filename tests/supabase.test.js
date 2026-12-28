// Checks supabase/schema.sql and the sign-in flows against a real Supabase. Skipped unless these are set:
//   SUPABASE_TEST_URL          the project URL
//   SUPABASE_TEST_PUBLIC_KEY   the publishable key, which DEVNOTE itself uses
//   SUPABASE_TEST_KEY          the secret key, only to create and delete the test accounts
//   SUPABASE_TEST_MAILPIT      optional: a local mail catcher, to test the emailed links
// It deletes the accounts it creates, but use a throwaway project all the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { createBackend } from '../src/backend/index.js';
import { createStore } from '../src/backend/store.js';
import { TYPES, validate } from '../shared/schema.js';
import { memoryStorage } from './memory-database.js';

const {
  SUPABASE_TEST_URL: url, SUPABASE_TEST_KEY: secretKey, SUPABASE_TEST_PUBLIC_KEY: publicKey,
  SUPABASE_TEST_MAILPIT: mailpit, SUPABASE_TEST_APP_URL: APP = 'http://localhost:3666/devnote/',
} = process.env;
const skip = !url || !secretKey || !publicKey;
const noMail = skip || !mailpit;
// APP stands for the address the site is published at. It must be among the project's allowed redirect URLs.

const quiet = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = skip ? null : createClient(url, secretKey, quiet);
const anonymous = () => createClient(url, publicKey, quiet);
const TABLES = ['tasks', 'bugs', 'updates', 'ideas', 'notes', 'activity', 'settings', 'backups'].map((t) => `devnote_${t}`);

/** Behaves like one browser: it keeps what the app stores in it. */
function browser() {
  const [local, tab] = [memoryStorage(), memoryStorage()];
  const app = createBackend({ url, key: publicKey, local, session: tab, appUrl: APP, failDelay: 0 });
  const call = async (method, path, body) => {
    try {
      return { status: 200, body: await app.request(method, path, body) };
    } catch (error) {
      return { status: error.status ?? 500, body: { error: error.message, ...(error.unconfirmed && { unconfirmed: true }) } };
    }
  };
  return { app, call, local, tab };
}

const newEmail = () => `devnote-test-${randomUUID()}@example.com`;
const newPassword = () => `pw-${randomUUID()}`;

/** Removes an account, and with it (on delete cascade) all of its data. */
async function deleteByEmail(email) {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = data.users.find((u) => u.email === email);
  if (user) await admin.auth.admin.deleteUser(user.id);
}

/** A confirmed account, logged in through devnote, and a database client that acts as it. */
async function account(t) {
  const [email, password] = [newEmail(), newPassword()];
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.equal(created.error, null);
  t.after(() => admin.auth.admin.deleteUser(created.data.user.id));

  const me = browser();
  const login = await me.call('POST', '/auth/login', { email, password, remember: true });
  assert.equal(login.status, 200, JSON.stringify(login.body));

  const own = await anonymous().auth.signInWithPassword({ email, password });
  assert.equal(own.error, null);
  const database = () => createClient(url, publicKey, {
    ...quiet, global: { headers: { Authorization: `Bearer ${own.data.session.access_token}` } },
  });
  return { ...me, email, password, id: created.data.user.id, database };
}

const data = async (me) => (await me.call('GET', '/data')).body.data;

test('every kind of record survives a round trip through the database', { skip }, async (t) => {
  const store = createStore((await account(t)).database());
  const id = Object.fromEntries([...TYPES, 'activity'].map((type) => [type, randomUUID()]));
  const now = new Date().toISOString();
  const input = { title: 'Integration ✓ 🚀 "quoted" \\ back', tags: 'one, two', version: 'v1', content: '```js\nx\n```', dueDate: '2026-03-04' };
  const extra = {
    tasks: { completedAt: now, archived: true }, bugs: {}, updates: {}, ideas: { taskId: id.tasks }, notes: { pinned: true, viewedAt: now },
  };
  const expected = Object.fromEntries(TYPES.map((type) => [type, {
    id: id[type], ...validate(type, input).value, ...extra[type], createdAt: now, updatedAt: now,
  }]));
  const entry = { id: id.activity, action: 'Task created', type: 'tasks', recordId: id.tasks, title: 'x', at: now };

  await store.change((d) => {
    for (const type of TYPES) d[type].unshift(expected[type]);
    d.activity.unshift(entry);
  });
  const saved = await store.read();
  for (const type of TYPES) assert.deepEqual(saved[type].find((r) => r.id === id[type]), expected[type], type);
  assert.deepEqual(saved.activity.find((r) => r.id === id.activity), entry);

  await store.change((d) => { d.tasks[0].title = 'Changed'; });
  assert.equal((await store.read()).tasks[0].title, 'Changed');
  await store.change((d) => { for (const type of [...TYPES, 'activity']) d[type] = []; });
  const after = await store.read();
  for (const type of TYPES) assert.deepEqual(after[type], [], `${type} removed`);
});

test('two devices changing different fields of one record keep both', { skip }, async (t) => {
  const me = await account(t);
  const [a, b] = [createStore(me.database()), createStore(me.database())];
  const id = randomUUID();
  const now = new Date().toISOString();
  const note = (d) => d.notes.find((n) => n.id === id);
  await a.change((d) => { d.notes.unshift({ id, title: 'shared', content: '', tags: [], createdAt: now, updatedAt: now }); });
  for (let round = 1; round <= 5; round++) {
    await Promise.all([
      a.change((d) => { note(d).content = `typed ${round}`; }),
      b.change((d) => { note(d).title = `renamed ${round}`; }),
    ]);
    const saved = note(await a.read());
    assert.deepEqual([saved.content, saved.title], [`typed ${round}`, `renamed ${round}`]);
  }
  await b.change((d) => { note(d).viewedAt = now; }); // an update of a single column
  assert.equal(note(await a.read()).viewedAt, now);
});

test('settings and the last ten backups are stored per account', { skip }, async (t) => {
  const me = await account(t);
  const other = await account(t);
  const store = createStore(me.database());
  const settings = { workspaceName: 'Integration', ownerName: 'Test', theme: 'dark' };
  for (let i = 1; i <= 11; i++) await store.change((d) => { d.settings = settings; }, { backup: `backup ${i}` });
  assert.deepEqual((await store.read()).settings, settings);
  assert.deepEqual((await data(other)).settings, { workspaceName: 'DEVNOTE', ownerName: '', theme: 'light' });

  const { data: backups, error } = await me.database().from('devnote_backups').select('reason').order('id');
  assert.equal(error, null);
  assert.deepEqual(backups.map((b) => b.reason), Array.from({ length: 10 }, (_, i) => `backup ${i + 2}`));
  assert.deepEqual((await other.database().from('devnote_backups').select('reason')).data, []);
});

test('one account cannot see or touch the data of another', { skip }, async (t) => {
  const owner = await account(t);
  const stranger = await account(t);
  const task = (await owner.call('POST', '/tasks', { title: 'Private task' })).body.record;
  await owner.call('PATCH', '/settings', { workspaceName: 'Private' });

  assert.equal((await data(owner)).tasks.length, 1);
  const seen = await data(stranger);
  assert.deepEqual([seen.tasks, seen.activity, seen.settings.workspaceName], [[], [], 'DEVNOTE']);
  assert.equal((await stranger.call('PATCH', `/tasks/${task.id}`, { title: 'taken' })).status, 404);
  assert.equal((await stranger.call('DELETE', `/tasks/${task.id}`, {})).status, 404);

  // Going around DEVNOTE, straight to Supabase, with their own login
  const direct = stranger.database();
  for (const table of TABLES) {
    const { data: rows, error } = await direct.from(table).select('*');
    assert.equal(error, null, table);
    assert.deepEqual(rows, [], `${table} shows nothing of someone else's`);
  }
  assert.deepEqual((await direct.from('devnote_tasks').update({ title: 'taken' }).eq('id', task.id).select()).data, []);
  assert.deepEqual((await direct.from('devnote_tasks').delete().eq('id', task.id).select()).data, []);
  const planted = await direct.from('devnote_tasks').insert({ id: randomUUID(), user_id: owner.id, title: 'planted' });
  assert.equal(planted.error?.code, '42501', 'cannot write into another account');
  const now = new Date().toISOString();
  const applied = await direct.rpc('devnote_apply', {
    changes: {
      insert: { tasks: [{ id: randomUUID(), user_id: owner.id, title: 'planted', description: '', category: '', priority: '', status: '', due_date: null, tags: [], notes: '', archived: false, completed_at: null, created_at: now, updated_at: now, sample: false }] },
      update: { tasks: [{ id: task.id, title: 'taken' }] },
      delete: { tasks: [task.id] },
    },
  });
  assert.equal(applied.error, null);

  const mine = await data(owner);
  assert.deepEqual(mine.tasks.map((r) => r.title), ['Private task']);
});

test("importing another account's export gives a separate copy", { skip }, async (t) => {
  const first = await account(t);
  const second = await account(t);
  await first.call('POST', '/tasks', { title: 'Shared by file' });
  const file = (await first.call('GET', '/export')).body;
  const imported = await second.call('POST', '/import', { file, mode: 'replace' });
  assert.equal(imported.status, 200, JSON.stringify(imported.body));
  await second.call('PATCH', `/tasks/${file.data.tasks[0].id}`, { title: 'Changed by the second' });
  assert.equal((await data(first)).tasks[0].title, 'Shared by file');
  assert.equal((await data(second)).tasks[0].title, 'Changed by the second');
});

test('without logging in, the publishable key reads and changes nothing', { skip }, async () => {
  const visitor = anonymous();
  const refused = (response) => response.error?.code === '42501'; // permission denied
  assert.ok(refused(await visitor.rpc('devnote_snapshot')), 'cannot call the read function');
  assert.ok(refused(await visitor.rpc('devnote_apply', { changes: { insert: {}, update: {}, delete: {} } })), 'cannot call the write function');
  for (const table of TABLES) assert.ok(refused(await visitor.from(table).select('*')), `cannot read ${table}`);
  assert.ok(refused(await visitor.from('devnote_tasks').insert({ title: 'intruder' })), 'cannot insert');
});

/** Rewrites the stored login as if the hour it lasts had passed. */
function expire(me) {
  const session = JSON.parse(me.local.getItem('devnote.session'));
  Object.assign(session, { expires_at: Math.floor(Date.now() / 1000) - 60, expires_in: 0 });
  me.local.setItem('devnote.session', JSON.stringify(session));
  return session;
}

test('a session is renewed when its hour is up, and logging out ends it', { skip }, async (t) => {
  const me = await account(t);
  const before = expire(me);
  assert.equal((await me.call('GET', '/data')).status, 200);
  const after = expire(me);
  assert.notEqual(after.refresh_token, before.refresh_token, 'the new tokens were stored');
  assert.equal((await me.call('GET', '/data')).status, 200);

  const copy = browser();
  copy.local.setItem('devnote.session', me.local.getItem('devnote.session'));
  assert.equal((await me.call('POST', '/auth/logout', {})).status, 200);
  assert.equal(me.local.getItem('devnote.session'), null, 'the login is forgotten');
  assert.equal((await me.call('GET', '/data')).status, 401);
  expire(copy);
  assert.equal((await copy.call('GET', '/data')).status, 401, 'a copied login cannot be renewed after logging out');
});

test('Google and GitHub start a private sign-in with Supabase', { skip }, async () => {
  const me = browser();
  const settings = await (await fetch(`${url}/auth/v1/settings`, { headers: { apikey: publicKey } })).json();
  for (const provider of ['google', 'github']) {
    const res = await me.call('POST', '/auth/oauth', { provider, remember: true });
    if (!settings.external[provider]) {
      assert.equal(res.status, 400);
      assert.match(res.body.error, /isn't turned on/);
      continue;
    }
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const to = new URL(res.body.url);
    assert.equal(to.pathname, '/auth/v1/authorize');
    assert.equal(to.searchParams.get('provider'), provider);
    assert.equal(to.searchParams.get('redirect_to'), APP);
    assert.ok(to.searchParams.get('code_challenge'), 'PKCE');
    assert.ok([...me.local.items.keys()].some((name) => name.endsWith('code-verifier')));
    const onward = await fetch(res.body.url, { redirect: 'manual' });
    assert.match(onward.headers.get('location'), new RegExp(provider));
  }
  const refused = await me.app.finishReturn('?error=access_denied&error_description=The+user+said+no');
  assert.equal(refused, '?auth=error&message=The+user+said+no');
});

/* ---- The emailed links --------------------------------------------------- */

/** The newest link Supabase mailed to `email`, followed as far as the address it sends the browser to. */
async function followEmail(email, seen = new Set()) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const list = await (await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const message = list.messages.find((m) => !seen.has(m.ID));
    if (message) {
      seen.add(message.ID);
      const { HTML } = await (await fetch(`${mailpit}/api/v1/message/${message.ID}`)).json();
      const link = HTML.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/)[1].replaceAll('&amp;', '&');
      const target = new URL((await fetch(link, { redirect: 'manual' })).headers.get('location'));
      assert.equal(target.origin + target.pathname, APP, target.href);
      return target.search;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No email arrived for ${email}`);
}

test('a new account is confirmed from the emailed link', { skip: noMail }, async (t) => {
  const [me, email, password] = [browser(), newEmail(), newPassword()];
  t.after(() => deleteByEmail(email));
  const signup = await me.call('POST', '/auth/signup', { email, password, remember: true });
  assert.deepEqual([signup.status, signup.body], [200, { ok: true, confirm: true }]);
  const early = await me.call('POST', '/auth/login', { email, password });
  assert.deepEqual([early.status, early.body.unconfirmed], [403, true]);

  assert.equal(await me.app.finishReturn(await followEmail(email)), '');
  assert.equal((await me.call('GET', '/data')).body.user.email, email);
});

test('a forgotten password is replaced from the emailed link', { skip: noMail }, async (t) => {
  const owner = await account(t);
  const me = browser();
  assert.equal((await me.call('POST', '/auth/forgot', { email: owner.email })).status, 200);
  assert.equal(await me.app.finishReturn(await followEmail(owner.email)), '?auth=reset');

  const next = newPassword();
  assert.equal((await me.call('POST', '/auth/password', { password: next })).status, 200);
  assert.equal((await browser().call('POST', '/auth/login', { email: owner.email, password: owner.password })).status, 401);
  assert.equal((await browser().call('POST', '/auth/login', { email: owner.email, password: next })).status, 200);
});

test('asking about an unknown email gives nothing away', { skip }, async () => {
  const res = await browser().call('POST', '/auth/forgot', { email: newEmail() });
  assert.deepEqual([res.status, res.body], [200, { ok: true }]);
});

test('a link opened in another browser says what to do', { skip: noMail }, async (t) => {
  const [email, password] = [newEmail(), newPassword()];
  t.after(() => deleteByEmail(email));
  await browser().call('POST', '/auth/signup', { email, password });
  const elsewhere = browser();
  assert.equal(await elsewhere.app.finishReturn(await followEmail(email)), '?auth=link');
  assert.equal((await elsewhere.call('POST', '/auth/login', { email, password })).status, 200, 'the email is confirmed all the same');
});
