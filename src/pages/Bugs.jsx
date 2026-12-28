import { useState } from 'react';
import { Plus, Bug, Pencil, Trash2 } from 'lucide-react';
import { SEVERITIES } from '../../shared/schema.js';
import { useStore } from '../store.jsx';
import { matches, openBug, formatDate, slug } from '../lib/utils.js';
import Filters, { NO_FILTERS } from '../components/Filters.jsx';
import { PageHeader, Empty, Badge, StatusSelect, Tags } from '../components/ui.jsx';

export default function Bugs() {
  const { data, setDialog, remove } = useStore();
  const [filters, setFilters] = useState(NO_FILTERS);
  const shown = data.bugs.filter((b) => matches('bugs', b, filters))
    .sort((a, b) => openBug(b) - openBug(a) || SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || b.createdAt.localeCompare(a.createdAt));

  return (
    <>
      <PageHeader title="Bug tracker" subtitle={`${data.bugs.filter(openBug).length} open of ${data.bugs.length}`}>
        <button className="btn primary" onClick={() => setDialog({ mode: 'form', type: 'bugs' })}><Plus size={16} />Report bug</button>
      </PageHeader>
      <Filters types={['bugs']} records={data.bugs} value={filters} onChange={setFilters} placeholder="Search bugs" />
      {shown.length === 0 ? (
        <Empty icon={Bug} title={data.bugs.length ? 'No bugs match' : 'No bugs recorded'}>
          <p>{data.bugs.length ? 'Try a different search or clear the filters.' : 'When something breaks, write it down here.'}</p>
        </Empty>
      ) : (
        <div className="table">
          <div className="thead" aria-hidden="true"><span>Bug</span><span>Severity</span><span>Status</span><span>Reported</span><span /></div>
          {shown.map((b) => (
            <article key={b.id} className={`tr sev-${slug(b.severity)}`}>
              <button className="row-main" onClick={() => setDialog({ mode: 'view', type: 'bugs', id: b.id })}>
                <span className="row-title">{b.title}</span>
                <span className="row-sub">{b.module && <span>{b.module}</span>}<Tags list={b.tags} /></span>
              </button>
              <span><Badge value={b.severity} /></span>
              <span><StatusSelect type="bugs" record={b} /></span>
              <span className="muted small-text">{formatDate(b.dateReported)}</span>
              <span className="tools">
                <button className="icon-btn" aria-label={`Edit ${b.title}`} onClick={() => setDialog({ mode: 'form', type: 'bugs', id: b.id })}><Pencil size={16} /></button>
                <button className="icon-btn" aria-label={`Delete ${b.title}`} onClick={() => remove('bugs', b)}><Trash2 size={16} /></button>
              </span>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
