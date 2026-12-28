import { useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { SCHEMAS } from '../../shared/schema.js';
import { allTags } from '../lib/utils.js';

export const NO_FILTERS = { q: '', category: '', priority: '', status: '', tag: '', from: '', to: '' };

const optionsFor = (types, name) =>
  [...new Set(types.flatMap((t) => SCHEMAS[t].fields.find((f) => f.name === name)?.options ?? []))];

export default function Filters({ types, records, value, onChange, placeholder = 'Search', autoFocus, children }) {
  const [open, setOpen] = useState(false);
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  const active = Object.entries(value).filter(([k, v]) => k !== 'q' && v).length;
  const priorities = [...new Set([...optionsFor(types, 'priority'), ...optionsFor(types, 'severity')])];
  const selects = [
    ['category', 'Category', optionsFor(types, 'category')],
    ['priority', types.length === 1 && types[0] === 'bugs' ? 'Severity' : 'Priority', priorities],
    ['status', 'Status', optionsFor(types, 'status')],
    ['tag', 'Tag', allTags(records)],
  ].filter(([, , options]) => options.length);

  return (
    <div className="filters">
      <div className="filter-row">
        <label className="search">
          <Search size={17} />
          <input type="search" value={value.q} onChange={set('q')} placeholder={placeholder} aria-label={placeholder} autoFocus={autoFocus} />
        </label>
        <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>
          <SlidersHorizontal size={16} />Filters{active > 0 && <span className="count">{active}</span>}
        </button>
        {children}
      </div>
      {open && (
        <div className="filter-panel">
          {selects.map(([key, label, options]) => (
            <label key={key}>{label}
              <select value={value[key]} onChange={set(key)}>
                <option value="">All</option>
                {options.map((o) => <option key={o}>{o}</option>)}
              </select>
            </label>
          ))}
          <label>Date from<input type="date" value={value.from} onChange={set('from')} /></label>
          <label>Date to<input type="date" value={value.to} onChange={set('to')} /></label>
          {active > 0 && <button className="link" onClick={() => onChange({ ...NO_FILTERS, q: value.q })}>Clear filters</button>}
        </div>
      )}
    </div>
  );
}
