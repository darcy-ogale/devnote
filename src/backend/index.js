// The app's "back end". It runs in the browser and talks straight to Supabase, so devnote needs no
// server of its own and any static host, such as GitHub Pages, can serve it.
import { createClient } from '@supabase/supabase-js';
import { validate } from '../../shared/schema.js';
import { createActions } from './actions.js';
import { SESSION, createAuth, createStorage } from './auth.js';
import { HttpError, createStore, explain, noteRow } from './store.js';

export function createBackend({
  url, key, local, session, appUrl, failDelay = 1000, fetch: send = fetch.bind(globalThis),
  autoRefresh = 'document' in globalThis,
}) {
  const project = new URL(url).origin;
  const timed = (input, init) => send(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(15000) });
  const storage = createStorage(local, session);
  const client = createClient(project, key, {
    auth: {
      flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: autoRefresh,
      storage, storageKey: SESSION,
    },
    global: { fetch: timed },
  });
  const auth = createAuth({ client, url: project, key, fetch: timed, storage, appUrl, failDelay });
  const act = createActions(createStore(client));

  // Kept at hand for the save made while the page closes, which has no time to look it up.
  let token = null;
  client.auth.onAuthStateChange((event, current) => { token = current?.access_token ?? null; });

  /** Writes a note's last changes in a single request that the browser finishes even if the page is gone. */
  async function saveOnClose(id, value) {
    const body = JSON.stringify({ changes: { insert: {}, update: { notes: [noteRow(id, value)] }, delete: {} } });
    // Nothing may be awaited before this line, or the page can be gone before the request leaves.
    const response = await send(`${project}/rest/v1/rpc/devnote_apply`, {
      method: 'POST', body,
      // Browsers only finish a request after closing if it is under 64 KB.
      keepalive: new TextEncoder().encode(body).length < 60000,
      headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    if (!response.ok) throw explain({ error: await response.json().catch(() => ({ message: response.statusText })), status: response.status });
  }

  async function handle(method, path, body, options) {
    if (path.startsWith('/auth/')) {
      const form = path.slice('/auth/'.length);
      if (!Object.hasOwn(auth.forms, form)) throw new HttpError(404, 'Not found.');
      return auth.forms[form](body ?? {});
    }

    const closing = options?.keepalive && method === 'PATCH' && token && path.match(/^\/notes\/([^/]+)$/);
    if (closing) {
      const { value, errors } = validate('notes', body, true);
      if (Object.keys(errors).length) throw new HttpError(400, Object.values(errors)[0]);
      await saveOnClose(closing[1], value);
      // Only reached if the page stayed after all, so hand back fresh data.
      const { data } = await act('GET', '/data');
      const record = data.notes.find((n) => n.id === closing[1]);
      if (!record) throw new HttpError(404, 'That item no longer exists.');
      return { data, record, user: await auth.user() };
    }

    const { email } = await auth.user();
    const answer = await act(method, path, body);
    return path === '/export' ? answer : { ...answer, user: { email } };
  }

  return {
    finishReturn: auth.finishReturn,
    async request(method, path, body, options) {
      try {
        return await handle(method, path, body, options);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        console.error(error);
        throw new HttpError(500, 'Devnote could not complete that. Try again.');
      }
    },
  };
}
