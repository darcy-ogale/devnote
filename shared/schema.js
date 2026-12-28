// One description of every record type, used by the API for validation and by the UI for forms.
export const CATEGORIES = ['General Task', 'New Feature', 'UI Improvement', 'Bug Fix', 'Refactoring', 'Research', 'Documentation', 'Other'];
export const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
export const TASK_STATUSES = ['Not Started', 'In Progress', 'On Hold', 'Completed'];
export const SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];
export const BUG_STATUSES = ['Open', 'Investigating', 'In Progress', 'Fixed', 'Closed'];
export const IDEA_STATUSES = ['New Idea', 'Planned', 'Considering', 'In Development', 'Implemented', 'Rejected'];

const title = (label) => ({ name: 'title', label, type: 'text', required: true, max: 200 });
const area = (name, label, extra) => ({ name, label, type: 'area', ...extra });
const select = (name, label, options, initial) => ({ name, label, type: 'select', options, initial: initial ?? options[0] });
const date = (name, label, extra) => ({ name, label, type: 'date', ...extra });
const tags = { name: 'tags', label: 'Tags (comma separated)', type: 'tags' };

export const SCHEMAS = {
  tasks: {
    one: 'task',
    fields: [
      title('Task title'), area('description', 'Description'),
      select('category', 'Category', CATEGORIES), select('priority', 'Priority', PRIORITIES, 'Medium'),
      select('status', 'Status', TASK_STATUSES), date('dueDate', 'Due date'), tags, area('notes', 'Notes'),
    ],
    flags: ['archived'],
  },
  bugs: {
    one: 'bug',
    fields: [
      title('Bug title'), area('description', 'Description'), area('steps', 'Steps to reproduce'),
      area('expected', 'Expected result'), area('actual', 'Actual result'),
      select('severity', 'Severity', SEVERITIES, 'Medium'), select('status', 'Status', BUG_STATUSES),
      date('dateReported', 'Date reported', { today: true }), date('dateFixed', 'Date fixed'),
      { name: 'module', label: 'Project or module', type: 'text', max: 100 }, tags, area('notes', 'Additional notes'),
    ],
    flags: [],
  },
  updates: {
    one: 'update',
    fields: [
      { name: 'version', label: 'Version number', type: 'text', required: true, max: 40, placeholder: 'v1.0.0' },
      title('Update title'), date('releaseDate', 'Release date', { today: true }), area('description', 'Description'),
      area('features', 'New features (one per line)'), area('improvements', 'Improvements (one per line)'),
      area('fixes', 'Bug fixes (one per line)'), area('other', 'Other changes (one per line)'), tags,
    ],
    flags: [],
  },
  ideas: {
    one: 'idea',
    fields: [
      title('Idea title'), area('description', 'Description'),
      select('category', 'Category', CATEGORIES, 'New Feature'), select('priority', 'Priority', PRIORITIES, 'Medium'),
      select('status', 'Status', IDEA_STATUSES), date('dateAdded', 'Date added', { today: true }), tags, area('notes', 'Notes'),
    ],
    flags: [],
  },
  notes: {
    one: 'note',
    fields: [
      title('Note title'), area('content', 'Content', { max: 200000 }), tags,
    ],
    flags: ['pinned'],
  },
};

export const TYPES = Object.keys(SCHEMAS);

const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

export function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Returns { value, errors }. With partial=true only the supplied fields are checked. */
export function validate(type, input, partial = false) {
  const value = {};
  const errors = {};
  const data = input && typeof input === 'object' ? input : {};
  for (const f of SCHEMAS[type].fields) {
    if (partial && !(f.name in data)) continue;
    let v = data[f.name];
    if (f.type === 'tags') {
      const list = Array.isArray(v) ? v : String(v ?? '').split(',');
      value[f.name] = [...new Set(list.map((t) => String(t).trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
      continue;
    }
    v = v == null || v === '' ? (f.type === 'select' ? f.initial : f.today && !partial ? today() : '') : String(v);
    if (f.type === 'text' || (f.required && f.type !== 'area')) v = v.trim();
    if (f.required && !v) errors[f.name] = `${f.label} is required`;
    else if (f.type === 'select' && !f.options.includes(v)) errors[f.name] = `${f.label} is not a valid choice`;
    else if (f.type === 'date' && v && !isDate(v)) errors[f.name] = `${f.label} is not a valid date`;
    else if (v.length > (f.max ?? 20000)) errors[f.name] = `${f.label} is too long`;
    value[f.name] = v;
  }
  for (const flag of SCHEMAS[type].flags) if (flag in data) value[flag] = Boolean(data[flag]);
  return { value, errors };
}
