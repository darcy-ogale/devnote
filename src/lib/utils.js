import { today } from '../../shared/schema.js';

export const TYPE_LABEL = { tasks: 'Task', bugs: 'Bug', updates: 'Update', ideas: 'Idea', notes: 'Note' };
export const PAGE_FOR = { tasks: 'tasks', bugs: 'bugs', updates: 'updates', ideas: 'ideas', notes: 'notes' };
export const DATE_FIELD = { tasks: 'dueDate', bugs: 'dateReported', updates: 'releaseDate', ideas: 'dateAdded', notes: 'updatedAt' };

export const openBug = (b) => !['Fixed', 'Closed'].includes(b.status);
export const overdue = (t) => t.dueDate && t.dueDate < today() && t.status !== 'Completed';
export const slug = (v) => String(v).toLowerCase().replace(/\s+/g, '-');
export const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The first words of a note as plain text, for the list. */
export const notePreview = (content) => content
  .replace(/^```.*$/gm, '')
  .replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s*)?/gm, '')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/[#*`>[\]]/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, 120) || 'Empty note';

export function formatDate(value) {
  if (!value) return '';
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function ago(value) {
  const minutes = Math.floor((Date.now() - Date.parse(value)) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)}d ago`;
  return formatDate(value);
}

/** Shared by every list page and by global search. Empty criteria match everything. */
export function matches(type, r, f) {
  if (f.q) {
    const text = Object.values(r).filter((v) => typeof v === 'string' || Array.isArray(v)).join('\n').toLowerCase();
    if (!f.q.toLowerCase().split(/\s+/).every((word) => text.includes(word))) return false;
  }
  if (f.category && r.category !== f.category) return false;
  if (f.priority && (r.priority ?? r.severity) !== f.priority) return false;
  if (f.status && r.status !== f.status) return false;
  if (f.tag && !r.tags?.includes(f.tag)) return false;
  const date = (r[DATE_FIELD[type]] || '').slice(0, 10);
  if (f.from && (!date || date < f.from)) return false;
  if (f.to && (!date || date > f.to)) return false;
  return true;
}

export const allTags = (records) => [...new Set(records.flatMap((r) => r.tags ?? []))].sort();
