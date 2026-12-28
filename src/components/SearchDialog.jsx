import { useState } from 'react';
import { SearchX } from 'lucide-react';
import { TYPES } from '../../shared/schema.js';
import { useStore } from '../store.jsx';
import { TYPE_LABEL, matches, formatDate, DATE_FIELD } from '../lib/utils.js';
import Modal from './Modal.jsx';
import Filters, { NO_FILTERS } from './Filters.jsx';
import { Empty, Badge } from './ui.jsx';

export default function SearchDialog({ onClose }) {
  const { data, setDialog } = useStore();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [type, setType] = useState('');
  const types = type ? [type] : TYPES;
  const results = types.flatMap((t) => data[t].filter((r) => matches(t, r, filters)).map((r) => ({ t, r })))
    .sort((a, b) => b.r.updatedAt.localeCompare(a.r.updatedAt));

  const open = (t, r) => {
    onClose();
    if (t === 'notes') location.hash = `#/notes/${r.id}`;
    else setDialog({ mode: 'view', type: t, id: r.id });
  };

  return (
    <Modal title="Search everything" onClose={onClose}>
      <Filters types={types} records={types.flatMap((t) => data[t])} value={filters} onChange={setFilters} placeholder="Search tasks, bugs, notes…" autoFocus />
      <div className="chips" role="group" aria-label="Type">
        {['', ...TYPES].map((t) => (
          <button key={t} className="chip" aria-pressed={type === t} onClick={() => setType(t)}>{t ? `${TYPE_LABEL[t]}s` : 'All'}</button>
        ))}
      </div>
      {results.length === 0 ? <Empty icon={SearchX} title="Nothing matches"><p>Try fewer words or clear a filter.</p></Empty> : (
        <ul className="results">
          {results.slice(0, 60).map(({ t, r }) => (
            <li key={r.id}>
              <button onClick={() => open(t, r)}>
                <span className="type">{TYPE_LABEL[t]}</span>
                <span className="grow">{r.title}</span>
                <Badge value={r.status} />
                <span className="muted small-text">{formatDate(r[DATE_FIELD[t]])}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {results.length > 60 && <p className="muted">Showing 60 of {results.length}. Add words or filters to narrow it down.</p>}
    </Modal>
  );
}
