// What each button in the app does to the data.
import { TYPES, validate, today } from '../../shared/schema.js';
import { HttpError, emptyData, exportFile, newId } from './store.js';
import { sampleRecords } from './sample.js';

const FIXED = ['Fixed', 'Closed'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Dates that follow from a record's status. */
function stamp(type, record) {
  if (type === 'tasks') record.completedAt = record.status === 'Completed' ? record.completedAt || new Date().toISOString() : '';
  if (type === 'bugs') record.dateFixed = FIXED.includes(record.status) ? record.dateFixed || today() : '';
}

function create(data, type, value, extra = {}) {
  const now = new Date().toISOString();
  const record = { id: newId(), ...value, ...extra, createdAt: now, updatedAt: now };
  stamp(type, record);
  data[type].unshift(record);
  return record;
}

function find(data, type, id) {
  const record = data[type].find((r) => r.id === id);
  if (!record) throw new HttpError(404, 'That item no longer exists.');
  return record;
}

/** Checks a whole import file and returns clean data, or throws with the reason. */
function cleanImport(file) {
  // The data/devnote.json file of the earlier version has the data at the top level.
  const body = file && !file.app && Array.isArray(file.tasks) ? { app: 'devnote', data: file } : file;
  if (!body || body.app !== 'devnote' || !body.data) throw new Error('This is not a DEVNOTE export file.');
  const result = emptyData();
  const time = (v) => new Date(typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : Date.now()).toISOString();
  const renamed = new Map(); // ids the database cannot hold get new ones
  const taken = new Set();
  for (const type of TYPES) {
    const list = body.data[type] ?? [];
    if (!Array.isArray(list)) throw new Error(`"${type}" in the file is not a list.`);
    result[type] = list.map((raw, i) => {
      const { value, errors } = validate(type, raw);
      if (Object.keys(errors).length) throw new Error(`${type} #${i + 1}: ${Object.values(errors)[0]}`);
      let id = UUID.test(raw.id) ? raw.id.toLowerCase() : null;
      if (!id || taken.has(id)) {
        id = newId();
        if (typeof raw.id === 'string') renamed.set(raw.id, id);
      }
      taken.add(id);
      const record = { ...value, id, createdAt: time(raw.createdAt), updatedAt: time(raw.updatedAt) };
      if (raw.completedAt) record.completedAt = time(raw.completedAt);
      if (raw.viewedAt) record.viewedAt = time(raw.viewedAt);
      if (type === 'ideas' && typeof raw.taskId === 'string') record.taskId = raw.taskId;
      if (raw.sample) record.sample = true;
      stamp(type, record);
      return record;
    });
  }
  for (const idea of result.ideas) if (idea.taskId) idea.taskId = renamed.get(idea.taskId) ?? idea.taskId.toLowerCase();
  result.settings = cleanSettings(body.data.settings ?? {}, result.settings);
  return result;
}

function cleanSettings(input, current) {
  const next = { ...current };
  if (typeof input.workspaceName === 'string') next.workspaceName = input.workspaceName.trim().slice(0, 40) || 'DEVNOTE';
  if (typeof input.ownerName === 'string') next.ownerName = input.ownerName.trim().slice(0, 40);
  if (['light', 'dark'].includes(input.theme)) next.theme = input.theme;
  return next;
}

/** Returns `act(method, path, body)` for the account whose data is in `store`. */
export function createActions(store) {
  /** Applies a change and answers with the new data, plus the record `fn` returned. */
  const change = async (type, fn, options) => {
    const { data, result } = await store.change(fn, options);
    return type ? { data, record: data[type].find((r) => r.id === result.id) } : { data };
  };
  const checked = (type, body, partial) => {
    const { value, errors } = validate(type, body, partial);
    if (Object.keys(errors).length) throw new HttpError(400, Object.values(errors)[0]);
    return value;
  };

  // The first line that fits wins, so fixed paths come before the ones with :type.
  const routes = [
    ['GET', 'data', async () => ({ data: await store.read() })],
    ['GET', 'export', async () => exportFile(await store.read())],
    ['PATCH', 'settings', (body) => change(null, (d) => { d.settings = cleanSettings(body, d.settings); })],
    ['POST', 'import', (body) => {
      let incoming;
      try { incoming = cleanImport(body.file); } catch (error) { throw new HttpError(400, error.message); }
      return change(null, (d) => {
        if (body.mode === 'replace') return Object.assign(d, incoming);
        for (const type of TYPES) {
          const byId = new Map(d[type].map((r) => [r.id, r]));
          for (const r of incoming[type]) {
            if (!byId.has(r.id) || r.updatedAt > byId.get(r.id).updatedAt) byId.set(r.id, r);
          }
          d[type] = [...byId.values()];
        }
      }, { backup: 'Before an import' });
    }],
    ['POST', 'sample', () => change(null, (d) => {
      if (TYPES.some((t) => d[t].some((r) => r.sample))) return;
      for (const [type, list] of Object.entries(sampleRecords())) {
        for (const raw of list) create(d, type, validate(type, raw).value, { sample: true });
      }
    })],
    ['DELETE', 'sample', () => change(null, (d) => {
      for (const type of [...TYPES, 'activity']) d[type] = d[type].filter((r) => !r.sample);
    })],
    ['DELETE', 'all', () => change(null, (d) => {
      Object.assign(d, { ...emptyData(), settings: d.settings });
    }, { backup: 'Before deleting all data' })],
    ['POST', 'tasks/archive-completed', () => change(null, (d) => {
      for (const t of d.tasks) if (t.status === 'Completed') t.archived = true;
    })],
    // Opening a note is not editing it, so this leaves updatedAt alone.
    ['POST', 'notes/:id/view', (body, { id }) => change(null, (d) => {
      find(d, 'notes', id).viewedAt = new Date().toISOString();
    })],
    ['POST', 'ideas/:id/convert', (body, { id }) => change('tasks', (d) => {
      const idea = find(d, 'ideas', id);
      if (idea.taskId && d.tasks.some((t) => t.id === idea.taskId)) throw new HttpError(409, 'This idea already has a task.');
      const task = create(d, 'tasks', validate('tasks', {
        title: idea.title, description: idea.description, category: idea.category,
        priority: idea.priority, tags: idea.tags, notes: idea.notes,
      }).value);
      Object.assign(idea, { status: 'In Development', taskId: task.id, updatedAt: task.createdAt });
      delete idea.sample;
      return task;
    })],
    ['POST', ':type', (body, { type }) => {
      const value = checked(type, body);
      return change(type, (d) => create(d, type, value));
    }],
    ['PATCH', ':type/:id', (body, { type, id }) => {
      const value = checked(type, body, true);
      return change(type, (d) => {
        const r = find(d, type, id);
        Object.assign(r, value, { updatedAt: new Date().toISOString() });
        delete r.sample; // once edited it is the user's own record
        if (type === 'tasks' && value.status && value.status !== 'Completed') r.archived = false;
        stamp(type, r);
        return r;
      });
    }],
    ['DELETE', ':type/:id', (body, { type, id }) => change(null, (d) => {
      find(d, type, id); // says so when it is already gone
      d[type] = d[type].filter((r) => r.id !== id);
    })],
  ];

  /** The names in `path` if it fits `pattern`, otherwise null. */
  const fit = (pattern, parts) => {
    const want = pattern.split('/');
    if (want.length !== parts.length) return null;
    const names = {};
    for (const [i, piece] of want.entries()) {
      if (piece.startsWith(':')) names[piece.slice(1)] = parts[i];
      else if (piece !== parts[i]) return null;
    }
    return names;
  };

  return async function act(method, path, body) {
    const parts = path.slice(1).split('/');
    for (const [verb, pattern, run] of routes) {
      const names = verb === method && fit(pattern, parts);
      if (!names) continue;
      if (names.type && !TYPES.includes(names.type)) throw new HttpError(404, 'Unknown record type.');
      return run(body ?? {}, names);
    }
    throw new HttpError(404, 'Not found.');
  };
}
