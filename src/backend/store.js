// Reads and writes one account's data through the two database functions in supabase/schema.sql.
import { SCHEMAS, TYPES } from '../../shared/schema.js';

// randomUUID is missing on plain http, as with "npm run dev:phone", so there is a fallback.
export const newId = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g,
  (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const emptyData = () => ({
  ...Object.fromEntries(TYPES.map((t) => [t, []])),
  activity: [],
  settings: { workspaceName: 'DEVNOTE', ownerName: '', theme: 'light' },
});

export const exportFile = (data) => ({ app: 'devnote', version: 1, exportedAt: new Date().toISOString(), data });

/* ---- App records <-> database rows ---------------------------------------
   The app uses camelCase names and '' for "no date"; Postgres uses snake_case and null. */

// Nothing adds to 'activity' any more. It is still handled so that "Delete all data" clears older entries.
const TABLES = [...TYPES, 'activity'];
const EXTRA = {
  tasks: { archived: 'flag', completedAt: 'stamp' },
  ideas: { taskId: 'link' },
  notes: { pinned: 'flag', viewedAt: 'visit' },
};
const fieldKind = (f) => (f.type === 'tags' || f.type === 'date' ? f.type : 'text');
const COLUMNS = Object.fromEntries(TYPES.map((type) => [type, {
  ...Object.fromEntries(SCHEMAS[type].fields.map((f) => [f.name, fieldKind(f)])),
  ...EXTRA[type], createdAt: 'time', updatedAt: 'time', sample: 'flag',
}]));
COLUMNS.activity = { action: 'text', type: 'text', recordId: 'text', title: 'text', at: 'time', sample: 'flag' };

const columnName = (field) => (field === 'at' ? 'happened_at' : field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`));
// Postgres cannot store a NUL character or half of a surrogate pair.
const clean = (value) => String(value ?? '').toWellFormed().replaceAll('\u0000', '');
// One spelling for every timestamp, because the app compares them as text.
const iso = (value) => new Date(value).toISOString();

const toDatabase = {
  text: clean,
  tags: (v) => (v ?? []).map(clean),
  date: (v) => v || null,
  time: (v) => v,
  stamp: (v) => v || null,
  visit: (v) => v || null,
  link: (v) => v || null,
  flag: Boolean,
};
// Returning undefined leaves the property off the record.
const fromDatabase = {
  text: (v) => v ?? '',
  tags: (v) => v ?? [],
  date: (v) => v ?? '',
  time: iso,
  stamp: (v) => (v ? iso(v) : ''),
  visit: (v) => (v ? iso(v) : undefined),
  link: (v) => v ?? undefined,
  flag: (v) => v || undefined,
};

const toRow = (table, record) => Object.fromEntries([['id', record.id],
  ...Object.entries(COLUMNS[table]).map(([field, kind]) => [columnName(field), toDatabase[kind](record[field])])]);

const fromRow = (table, row) => Object.fromEntries([['id', row.id],
  ...Object.entries(COLUMNS[table]).map(([field, kind]) => [field, fromDatabase[kind](row[columnName(field)])])
    .filter(([, value]) => value !== undefined)]);

const toSettings = (s) => ({ workspace_name: clean(s.workspaceName), owner_name: clean(s.ownerName), theme: s.theme });
const fromSettings = (row) => (row
  ? { workspaceName: row.workspace_name, ownerName: row.owner_name, theme: row.theme }
  : emptyData().settings);

/** One note's changed fields as a row, for a save that cannot read the note first. */
export function noteRow(id, value) {
  const fields = { ...value, updatedAt: new Date().toISOString(), sample: false };
  return { id, ...Object.fromEntries(Object.entries(fields)
    .map(([field, v]) => [columnName(field), toDatabase[COLUMNS.notes[field]](v)])) };
}

/** The smallest set of writes that turns `before` into `after`. */
function difference(before, after) {
  const changes = { insert: {}, update: {}, delete: {} };
  for (const table of TABLES) {
    const old = new Map(before[table].map((r) => [r.id, toRow(table, r)]));
    for (const record of after[table]) {
      const row = toRow(table, record);
      const previous = old.get(row.id);
      old.delete(row.id);
      if (!previous) (changes.insert[table] ??= []).push(row);
      else {
        // Only the changed columns, so writes made elsewhere to other columns survive.
        const changed = Object.entries(row).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(previous[k]));
        if (changed.length) (changes.update[table] ??= []).push({ id: row.id, ...Object.fromEntries(changed) });
      }
    }
    if (old.size) changes.delete[table] = [...old.keys()];
  }
  const settings = toSettings(after.settings);
  if (JSON.stringify(settings) !== JSON.stringify(toSettings(before.settings))) changes.settings = settings;
  return changes;
}

const hasChanges = (c) => Boolean(c.settings || c.backup
  || [c.insert, c.update, c.delete].some((group) => Object.keys(group).length));

/** Turns a Supabase error into something a person can act on. */
export function explain({ error, status }) {
  console.warn(`Supabase error ${status} ${error.code ?? ''}: ${error.message}`);
  if (/^PGRST30/.test(error.code)) return new HttpError(401, 'Your session ended. Log in again.');
  let message = `Supabase could not complete that: ${error.message}`;
  if (!status || /fetch failed|aborted|timeout/i.test(error.message)) {
    message = 'Cannot reach Supabase. Check your connection, and that your project is not paused.';
  } else if (['PGRST202', 'PGRST205', '42P01', '42883'].includes(error.code)) {
    message = 'The database is not set up. Open the Supabase SQL Editor, run supabase/schema.sql, then reload.';
  } else if (status === 401 && error.code !== '42501') {
    message = 'Supabase rejected the key. Check the publishable key in src/project.js.';
  } else if (status === 403 || error.code === '42501') {
    message = 'Supabase refused access. Run supabase/schema.sql again in the SQL Editor, then reload.';
  }
  return new HttpError(503, message);
}

/** Returns a function that runs pieces of work one after another. */
export function oneAtATime() {
  let queue = Promise.resolve();
  return (work) => {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  };
}

/**
 * The data of one account. `client` is a supabase-js client signed in as that account.
 * `inTurn` keeps a read from landing in the middle of a change made here.
 */
export function createStore(client, inTurn = oneAtATime()) {
  const run = async (name, args) => {
    const response = await client.rpc(name, args);
    if (response.error) throw explain(response);
    return response.data;
  };
  const load = async () => {
    const snapshot = await run('devnote_snapshot');
    return {
      ...Object.fromEntries(TABLES.map((t) => [t, snapshot[t].map((row) => fromRow(t, row))])),
      settings: fromSettings(snapshot.settings),
    };
  };

  return {
    read: () => inTurn(load),
    /**
     * Reads the latest data, lets `fn` edit a copy and saves the difference in one transaction.
     * With `backup` (a reason), the data as it was is stored in devnote_backups in the same step.
     */
    change: (fn, { backup } = {}) => inTurn(async () => {
      const before = await load();
      const after = structuredClone(before);
      const result = fn(after);
      const changes = difference(before, after);
      if (backup) changes.backup = { reason: backup, data: exportFile(before) };
      if (hasChanges(changes)) await run('devnote_apply', { changes });
      // Hand back exactly what a fresh read would show.
      const data = {
        ...Object.fromEntries(TABLES.map((t) => [t, after[t].map((r) => fromRow(t, toRow(t, r)))])),
        settings: fromSettings(toSettings(after.settings)),
      };
      return { result, data };
    }),
  };
}
