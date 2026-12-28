// The app's own logic, with a stand-in for Supabase. It runs in the browser, so no server is involved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/backend/store.js';
import { createActions } from '../src/backend/actions.js';
import { createBackend } from '../src/backend/index.js';
import { configProblem, settingsFrom } from '../src/backend/config.js';
import { PROJECT } from '../src/project.js';
import { memoryDatabase, memoryStorage } from './memory-database.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The app of someone who is logged in, whose data is `database`. */
async function start(t, database = memoryDatabase()) {
  const actions = createActions(createStore(database));
  const call = async (method, url, body) => {
    try {
      return { status: 200, body: JSON.parse(JSON.stringify(await actions(method, url, body))) };
    } catch (error) {
      return { status: error.status ?? 500, body: { error: error.message } };
    }
  };
  const data = async () => (await call('GET', '/data')).body.data;
  return { database, call, data };
}

test('records are validated and saved as database rows', async (t) => {
  const { call, data, database } = await start(t);
  assert.equal((await call('POST', '/tasks', { title: '   ' })).status, 400);
  assert.equal((await call('POST', '/tasks', { title: 'x', dueDate: '2026-02-30' })).status, 400);
  assert.equal(database.writes.length, 0);

  const { record } = (await call('POST', '/tasks', { title: 'Ship it', tags: 'a, b, a' })).body;
  assert.match(record.id, UUID);
  assert.deepEqual(record.tags, ['a', 'b']);
  const row = database.tables.tasks.get(record.id);
  assert.deepEqual(row.tags, ['a', 'b']);
  assert.equal(row.due_date, null);
  assert.equal(row.completed_at, null);
  assert.equal(row.archived, false);
  assert.equal(row.sample, false);

  const stored = (await data()).tasks[0];
  assert.equal(stored.createdAt, record.createdAt, 'timestamps read back exactly as they were sent');
  assert.equal(stored.dueDate, '');
});

test('status changes set and clear the related dates', async (t) => {
  const { call, database } = await start(t);
  const task = (await call('POST', '/tasks', { title: 'Ship it' })).body.record;
  const done = (await call('PATCH', `/tasks/${task.id}`, { status: 'Completed' })).body;
  assert.ok(done.record.completedAt);
  assert.equal(done.record.title, 'Ship it');
  assert.deepEqual(done.data.activity, [], 'no record of actions is kept');

  const bug = (await call('POST', '/bugs', { title: 'Crash' })).body.record;
  assert.ok((await call('PATCH', `/bugs/${bug.id}`, { status: 'Fixed' })).body.record.dateFixed);
  assert.equal((await call('PATCH', `/bugs/${bug.id}`, { status: 'Open' })).body.record.dateFixed, '');
  assert.equal(database.tables.bugs.get(bug.id).date_fixed, null);
});

test('only what changed is written', async (t) => {
  const { call, database } = await start(t);
  const first = (await call('POST', '/tasks', { title: 'One' })).body.record;
  await call('POST', '/tasks', { title: 'Two' });
  await call('PATCH', `/tasks/${first.id}`, { priority: 'High' });
  const write = database.writes.at(-1);
  assert.equal(write.update.tasks.length, 1);
  assert.deepEqual(Object.keys(write.update.tasks[0]).sort(), ['id', 'priority', 'updated_at']);
  assert.deepEqual(write.insert, {}, 'a change writes nothing besides the change');
  assert.deepEqual(write.delete, {});
});

test('two devices changing one note at the same moment keep both changes', async (t) => {
  // A phone and a computer can save at the same moment.
  const a = await start(t);
  const b = await start(t, a.database);
  const note = (await a.call('POST', '/notes', { title: 'n' })).body.record;
  await Promise.all([
    a.call('PATCH', `/notes/${note.id}`, { content: 'typed text' }),
    b.call('PATCH', `/notes/${note.id}`, { pinned: true }),
  ]);
  const saved = (await a.data()).notes[0];
  assert.equal(saved.content, 'typed text');
  assert.equal(saved.pinned, true);
});

test('an idea becomes one task, even when asked twice at once', async (t) => {
  const { call, data } = await start(t);
  const idea = (await call('POST', '/ideas', { title: 'Shortcuts' })).body.record;
  const results = await Promise.all([1, 2].map(() => call('POST', `/ideas/${idea.id}/convert`, {})));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const saved = await data();
  assert.equal(saved.tasks.length, 1);
  assert.equal(saved.ideas[0].taskId, saved.tasks[0].id);
});

test('deleting removes the row, and a missing item is reported', async (t) => {
  const { call, database } = await start(t);
  const task = (await call('POST', '/tasks', { title: 'Temp' })).body.record;
  assert.equal((await call('DELETE', `/tasks/${task.id}`, {})).status, 200);
  assert.equal(database.tables.tasks.size, 0);
  assert.equal((await call('DELETE', `/tasks/${task.id}`, {})).status, 404);
  assert.equal((await call('PATCH', `/tasks/${task.id}`, { title: 'x' })).status, 404);
  assert.equal((await call('POST', '/nonsense', { title: 'x' })).status, 404);
});

test('data is still there after the app is opened again', async (t) => {
  const first = await start(t);
  await first.call('POST', '/tasks', { title: 'Keep me' });
  await first.call('PATCH', '/settings', { workspaceName: 'Mine', theme: 'dark' });
  const second = await start(t, first.database);
  const saved = await second.data();
  assert.equal(saved.tasks[0].title, 'Keep me');
  assert.deepEqual(saved.settings, { workspaceName: 'Mine', ownerName: '', theme: 'dark' });
});

test('delete all and replace keep a backup, and an export restores everything', async (t) => {
  const { call, data, database } = await start(t);
  const idea = (await call('POST', '/ideas', { title: 'Shortcuts' })).body.record;
  await call('POST', `/ideas/${idea.id}/convert`, {});
  await call('POST', '/bugs', { title: 'Crash' });
  const exported = (await call('GET', '/export')).body;

  await call('DELETE', '/all', {});
  assert.equal((await data()).tasks.length, 0);
  assert.equal(database.backups.length, 1);
  assert.equal(database.backups[0].data.app, 'devnote');
  assert.equal(database.backups[0].data.data.tasks.length, 1);

  assert.equal((await call('POST', '/import', { file: { app: 'other' }, mode: 'replace' })).status, 400);
  const restored = (await call('POST', '/import', { file: exported, mode: 'replace' })).body.data;
  assert.equal(restored.bugs[0].title, 'Crash');
  assert.equal(restored.ideas[0].taskId, restored.tasks[0].id, 'the idea still points at its task');
  assert.equal(database.backups.length, 2);
});

test('the data/devnote.json file from the earlier version can be imported', async (t) => {
  const { call, data } = await start(t);
  const old = {
    tasks: [{ id: 'not-a-uuid', title: 'From the file', createdAt: '2026-01-02T03:04:05.000Z' }],
    bugs: [], updates: [], notes: [],
    ideas: [{ id: '7f1c0a5e-2b0d-4a8e-9a51-3f4f3f9f2a10', title: 'Linked', taskId: 'not-a-uuid' }],
    activity: [],
    settings: { workspaceName: 'Old space', theme: 'light' },
  };
  assert.equal((await call('POST', '/import', { file: old, mode: 'replace' })).status, 200);
  const saved = await data();
  assert.equal(saved.tasks[0].title, 'From the file');
  assert.equal(saved.tasks[0].createdAt, '2026-01-02T03:04:05.000Z');
  assert.match(saved.tasks[0].id, UUID, 'the database only takes UUIDs');
  assert.equal(saved.ideas[0].taskId, saved.tasks[0].id);
  assert.equal(saved.settings.workspaceName, 'Old space');
});

test('examples load once and can be removed without touching your own records', async (t) => {
  const { call, data } = await start(t);
  await call('POST', '/tasks', { title: 'Mine' });
  await call('POST', '/sample', {});
  const loaded = (await data()).tasks.length;
  await call('POST', '/sample', {});
  assert.equal((await data()).tasks.length, loaded);
  await call('DELETE', '/sample', {});
  assert.deepEqual((await data()).tasks.map((r) => r.title), ['Mine']);
});

test('text the database cannot store is cleaned up', async (t) => {
  const { call } = await start(t);
  const { status, body } = await call('POST', '/tasks', { title: 'ok\u0000\ud800' });
  assert.equal(status, 200);
  assert.equal(body.record.title, 'ok\ufffd');
});

test('problems with Supabase are explained', async (t) => {
  const { call, database } = await start(t);
  const cases = [
    [404, { code: 'PGRST202', message: 'Could not find the function public.devnote_snapshot' }, /schema\.sql/],
    [401, { message: 'Invalid API key' }, /publishable key in src\/project\.js/],
    [403, { code: '42501', message: 'permission denied for function devnote_snapshot' }, /schema\.sql/],
    [0, { message: 'TypeError: fetch failed' }, /Cannot reach Supabase/],
    [500, { code: 'XX000', message: 'something odd' }, /something odd/],
  ];
  for (const [status, error, expected] of cases) {
    database.failWith = { data: null, error, status };
    const res = await call('GET', '/data');
    assert.equal(res.status, 503);
    assert.match(res.body.error, expected);
  }
  database.failWith = { data: null, error: { code: 'PGRST301', message: 'JWT expired' }, status: 401 };
  assert.equal((await call('GET', '/data')).status, 401, 'an expired session means logging in again');
  database.failWith = null;
  assert.equal((await call('POST', '/tasks', { title: 'works again' })).status, 200);
});

/* ---- Accounts ------------------------------------------------------------
   The real login code, with a stand-in for Supabase's answers. */

const URL_ = 'https://abcd.supabase.co';
const KEY = 'sb_publishable_test';
const APP = 'https://someone.github.io/devnote/';
const jwt = (claims) => ['{"alg":"HS256","typ":"JWT"}', JSON.stringify(claims), 'signature']
  .map((part) => Buffer.from(part).toString('base64url')).join('.');

const session = () => {
  const user = { id: '7f1c0a5e-2b0d-4a8e-9a51-3f4f3f9f2a10', email: 'dev@example.com', aud: 'authenticated' };
  const expires = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: jwt({ sub: user.id, email: user.email, exp: expires }), refresh_token: 'refresh-1',
    token_type: 'bearer', expires_in: 3600, expires_at: expires, user,
  };
};

const EMPTY = { tasks: [], bugs: [], updates: [], ideas: [], notes: [], activity: [], settings: null };

function visit(answer = () => assert.fail('Supabase should not be called'), stores = {}) {
  const calls = [];
  const sent = [];
  const fetch = async (input, init = {}) => {
    const url = new URL(input);
    calls.push(`${init.method ?? 'GET'} ${url.pathname}`);
    sent.push({ url, init });
    const [status, body] = answer(url, init);
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  };
  const local = stores.local ?? memoryStorage();
  const tab = stores.tab ?? memoryStorage();
  const app = createBackend({ url: URL_, key: KEY, fetch, local, session: tab, appUrl: APP, failDelay: 0 });
  const call = async (method, url, body, options) => {
    try {
      return { status: 200, body: await app.request(method, url, body, options) };
    } catch (error) {
      return { status: error.status ?? 500, body: { error: error.message, ...(error.unconfirmed && { unconfirmed: true }) } };
    }
  };
  return { app, call, calls, sent, local, tab };
}

/** A stand-in Supabase that lets anyone log in. */
const friendly = (url) => {
  if (url.pathname === '/auth/v1/token') return [200, session()];
  if (url.pathname === '/rest/v1/rpc/devnote_snapshot') return [200, EMPTY];
  return url.pathname === '/auth/v1/recover' ? [200, {}] : [204];
};
const signIn = (who, remember) => who.call('POST', '/auth/login', { email: 'dev@example.com', password: 'correct horse', remember });

test('without logging in nothing can be read or changed', async () => {
  const { call, calls } = visit();
  for (const [method, url, body] of [['GET', '/data'], ['GET', '/export'], ['POST', '/tasks', { title: 'x' }],
    ['DELETE', '/all', {}], ['POST', '/import', {}], ['POST', '/auth/password', { password: 'long enough' }]]) {
    assert.equal((await call(method, url, body)).status, 401, `${method} ${url}`);
  }
  assert.deepEqual(calls, []);
});

test('a login the database does not accept means logging in again', async () => {
  const local = memoryStorage();
  local.setItem('devnote.session', JSON.stringify(session()));
  const { call } = visit(() => [401, { code: 'PGRST301', message: 'JWSError' }], { local });
  assert.equal((await call('GET', '/data')).status, 401);
});

test('login forms are checked before anything is sent to Supabase', async () => {
  const { call, calls } = visit();
  const cases = [
    ['/auth/login', { email: 'not an email', password: 'x' }, /email/i],
    ['/auth/login', { email: 'dev@example.com', password: '' }, /password/i],
    ['/auth/signup', { email: 'dev@example.com', password: '1234567' }, /8 characters/],
    ['/auth/forgot', { email: '' }, /email/i],
    ['/auth/resend', { email: 'x@' }, /email/i],
    ['/auth/oauth', { provider: 'facebook' }, /Google or GitHub/],
  ];
  for (const [url, body, expected] of cases) {
    const res = await call('POST', url, body);
    assert.equal(res.status, 400, url);
    assert.match(res.body.error, expected);
  }
  assert.deepEqual(calls, []);
});

test('the login is kept after closing the browser only with "Remember me"', async () => {
  const kept = visit(friendly);
  assert.equal((await signIn(kept, true)).status, 200);
  assert.ok(kept.local.items.has('devnote.session'));
  assert.ok(!kept.tab.items.has('devnote.session'));
  // Closing the browser empties sessionStorage; the next visit finds only localStorage.
  const later = visit(friendly, { local: kept.local });
  assert.equal((await later.call('GET', '/data')).body.user.email, 'dev@example.com');

  const brief = visit(friendly);
  await signIn(brief, false);
  assert.ok(brief.tab.items.has('devnote.session'));
  assert.ok(!brief.local.items.has('devnote.session'));
  assert.equal((await brief.call('GET', '/data')).status, 200, 'still logged in while the tab is open');
  const reopened = visit(friendly, { local: brief.local });
  assert.equal((await reopened.call('GET', '/data')).status, 401);
});

test('a wrong password and an unconfirmed email are explained', async () => {
  let error;
  const { call } = visit(() => [400, error]);
  const login = () => call('POST', '/auth/login', { email: 'dev@example.com', password: 'whatever' });
  error = { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' };
  assert.deepEqual(await login(), { status: 401, body: { error: 'Wrong email or password.' } });
  error = { code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' };
  const res = await login();
  assert.equal(res.status, 403);
  assert.equal(res.body.unconfirmed, true, 'so the page can offer to send the email again');
  assert.match(res.body.error, /Confirm your email/);
});

test('logging out forgets the login even when Supabase cannot be reached', async () => {
  let online = true;
  const who = visit((url) => {
    if (!online) throw new TypeError('fetch failed');
    return friendly(url);
  });
  await signIn(who, true);
  online = false;
  assert.equal((await who.call('POST', '/auth/logout', {})).status, 200);
  assert.ok(!who.local.items.has('devnote.session'));
  assert.equal((await who.call('GET', '/data')).status, 401);
});

test('an emailed password link opens the new password screen', async () => {
  const who = visit(friendly);
  await who.call('POST', '/auth/forgot', { email: 'dev@example.com' });
  assert.equal(who.sent[0].url.searchParams.get('redirect_to'), APP, 'the email leads back to this app');
  assert.equal(await who.app.finishReturn('?code=one-time-code'), '?auth=reset');
  assert.equal((await who.call('GET', '/data')).status, 200, 'and the person is logged in');
});

test('a link that cannot be finished here says so', async () => {
  const who = visit();
  assert.equal(await who.app.finishReturn(''), null);
  assert.equal(await who.app.finishReturn('?theme=dark'), null);
  assert.equal(await who.app.finishReturn('?code=asked-for-somewhere-else'), '?auth=link');
  assert.equal(await who.app.finishReturn('?error=access_denied&error_description=The+user+said+no'), '?auth=error&message=The+user+said+no');
  assert.deepEqual(who.calls, []);
});

test('text still unsaved when the page closes is sent in one request that outlives it', async () => {
  const who = visit(friendly);
  await signIn(who, true);
  const id = '2b0d7f1c-0a5e-4a8e-9a51-3f4f3f9f2a10';
  const pending = who.call('PATCH', `/notes/${id}`, { content: 'last words' }, { keepalive: true });
  const last = who.sent.at(-1);
  assert.equal(last.url.pathname, '/rest/v1/rpc/devnote_apply', 'sent at once, before the page can go away');
  assert.equal(last.init.keepalive, true);
  const { changes } = JSON.parse(last.init.body);
  assert.deepEqual(Object.keys(changes.update.notes[0]).sort(), ['content', 'id', 'sample', 'updated_at']);
  assert.equal(changes.update.notes[0].content, 'last words');
  assert.deepEqual([changes.insert, changes.delete], [{}, {}]);
  await pending;
});

test('a missing or dangerous key is caught', () => {
  const role = (name) => jwt({ role: name });
  assert.match(configProblem({}), /SUPABASE_URL.*SUPABASE_PUBLISHABLE_KEY/s);
  assert.match(configProblem({ SUPABASE_URL: URL_ }), /SUPABASE_PUBLISHABLE_KEY/);
  // The secret key ignores Row Level Security, so every account would see everyone's data.
  assert.match(configProblem({ SUPABASE_URL: URL_, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_abc' }), /secret key/);
  assert.match(configProblem({ SUPABASE_URL: URL_, SUPABASE_PUBLISHABLE_KEY: role('service_role') }), /secret key/);
  assert.match(configProblem({ SUPABASE_URL: 'https://supabase.com/dashboard/project/abcd', SUPABASE_PUBLISHABLE_KEY: KEY }), /Project URL/);
  assert.match(configProblem({ SUPABASE_URL: 'abcd', SUPABASE_PUBLISHABLE_KEY: KEY }), /Project URL/);
  assert.match(configProblem({ SUPABASE_URL: URL_, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_...' }), /example/);
  assert.equal(configProblem({ SUPABASE_URL: URL_, SUPABASE_PUBLISHABLE_KEY: KEY }), null);
  assert.equal(configProblem({ SUPABASE_URL: URL_, SUPABASE_PUBLISHABLE_KEY: role('anon') }), null);
});

test('the app uses the Supabase project built into it, unless you give your own', () => {
  assert.equal(configProblem(settingsFrom({})), null);
  assert.deepEqual(settingsFrom({ VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: ' ' }), PROJECT);
  assert.deepEqual(settingsFrom({ VITE_SUPABASE_URL: URL_, VITE_SUPABASE_PUBLISHABLE_KEY: KEY }),
    { SUPABASE_URL: URL_, SUPABASE_PUBLISHABLE_KEY: KEY });
  assert.match(configProblem(settingsFrom({ VITE_SUPABASE_URL: URL_ })), /SUPABASE_PUBLISHABLE_KEY/);
});

test('a build stops before a secret key can be published', async (t) => {
  const { default: config } = await import('../vite.config.js');
  const before = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  t.after(() => { if (before === undefined) delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY; else process.env.VITE_SUPABASE_PUBLISHABLE_KEY = before; });
  process.env.VITE_SUPABASE_URL = URL_;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_secret_abc';
  assert.throws(() => config({ mode: 'production', command: 'build' }), /secret key/);
  delete process.env.VITE_SUPABASE_URL;
});
