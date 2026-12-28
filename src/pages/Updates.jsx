import { useState } from 'react';
import { Plus, History, Pencil, Trash2 } from 'lucide-react';
import { useStore } from '../store.jsx';
import { matches, formatDate, count } from '../lib/utils.js';
import Filters, { NO_FILTERS } from '../components/Filters.jsx';
import { PageHeader, Empty, Tags } from '../components/ui.jsx';

const SECTIONS = [['features', 'New features'], ['improvements', 'Improvements'], ['fixes', 'Bug fixes'], ['other', 'Other changes']];
const lines = (text) => (text || '').split('\n').map((l) => l.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean);

export default function Updates() {
  const { data, setDialog, remove } = useStore();
  const [filters, setFilters] = useState(NO_FILTERS);
  const shown = data.updates.filter((u) => matches('updates', u, filters))
    .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || b.createdAt.localeCompare(a.createdAt));

  return (
    <>
      <PageHeader title="Updates & changelog" subtitle={count(data.updates.length, 'release')}>
        <button className="btn primary" onClick={() => setDialog({ mode: 'form', type: 'updates' })}><Plus size={16} />New update</button>
      </PageHeader>
      <Filters types={['updates']} records={data.updates} value={filters} onChange={setFilters} placeholder="Search updates" />
      {shown.length === 0 ? (
        <Empty icon={History} title={data.updates.length ? 'No updates match' : 'No updates yet'}>
          <p>{data.updates.length ? 'Try a different search.' : 'Log what changed in each version of your project.'}</p>
        </Empty>
      ) : (
        <ol className="timeline">
          {shown.map((u) => (
            <li key={u.id}>
              <article className="card">
                <div className="card-top">
                  <span className="version">{u.version}</span>
                  <time className="muted small-text">{formatDate(u.releaseDate)}</time>
                  <span className="spacer" />
                  <button className="icon-btn" aria-label={`Edit ${u.title}`} onClick={() => setDialog({ mode: 'form', type: 'updates', id: u.id })}><Pencil size={16} /></button>
                  <button className="icon-btn" aria-label={`Delete ${u.title}`} onClick={() => remove('updates', u)}><Trash2 size={16} /></button>
                </div>
                <h3>{u.title}</h3>
                {u.description && <p className="pre">{u.description}</p>}
                {SECTIONS.filter(([key]) => lines(u[key]).length).map(([key, label]) => (
                  <div key={key}><h4>{label}</h4><ul>{lines(u[key]).map((l, i) => <li key={i}>{l}</li>)}</ul></div>
                ))}
                <p className="meta"><Tags list={u.tags} /></p>
              </article>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
