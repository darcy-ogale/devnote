// A stand-in for Supabase in tests. It behaves like the two database functions in supabase/schema.sql.
const ORDER = {
  tasks: 'created_at', bugs: 'created_at', updates: 'created_at', ideas: 'created_at', notes: 'created_at',
  activity: 'happened_at',
};
const TIMES = ['created_at', 'updated_at', 'completed_at', 'viewed_at', 'happened_at'];

// Postgres writes timestamps differently from JavaScript, so the stand-in does too.
const asPostgres = (row) => {
  const copy = { ...row };
  for (const key of TIMES) if (copy[key]) copy[key] = copy[key].replace('Z', '+00:00');
  return copy;
};

export function memoryDatabase() {
  const tables = Object.fromEntries(Object.keys(ORDER).map((name) => [name, new Map()]));
  const database = {
    tables,
    settings: null,
    backups: [],
    writes: [],
    failWith: null,
    async rpc(name, args) {
      await new Promise((resolve) => setTimeout(resolve, 5)); // network delay, so overlapping requests overlap
      if (database.failWith) return database.failWith;
      if (name === 'devnote_snapshot') {
        const data = Object.fromEntries(Object.entries(ORDER).map(([table, key]) => [
          table, [...tables[table].values()].sort((a, b) => b[key].localeCompare(a[key])).map(asPostgres),
        ]));
        data.settings = database.settings;
        return { data: structuredClone(data), error: null, status: 200 };
      }
      const changes = JSON.parse(JSON.stringify(args.changes));
      database.writes.push(changes);
      if (changes.backup) database.backups.push(changes.backup);
      for (const [table, ids] of Object.entries(changes.delete)) for (const id of ids) tables[table].delete(id);
      for (const [table, rows] of Object.entries(changes.insert)) for (const row of rows) tables[table].set(row.id, row);
      // An update only touches the columns that were sent.
      for (const [table, rows] of Object.entries(changes.update)) {
        for (const row of rows) if (tables[table].has(row.id)) tables[table].set(row.id, { ...tables[table].get(row.id), ...row });
      }
      if (changes.settings) database.settings = changes.settings;
      return { data: null, error: null, status: 204 };
    },
  };
  return database;
}

/** Browser storage, as localStorage and sessionStorage behave. */
export function memoryStorage() {
  const items = new Map();
  return {
    items,
    getItem: (name) => items.get(name) ?? null,
    setItem: (name, value) => items.set(name, String(value)),
    removeItem: (name) => items.delete(name),
  };
}
