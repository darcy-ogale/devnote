import { useState } from 'react';
import { Plus, Lightbulb, Pencil, Trash2, ArrowRightCircle, Check } from 'lucide-react';
import { useStore } from '../store.jsx';
import { matches, formatDate, count } from '../lib/utils.js';
import Filters, { NO_FILTERS } from '../components/Filters.jsx';
import { PageHeader, Empty, Badge, StatusSelect, Tags } from '../components/ui.jsx';

export default function Ideas() {
  const { data, setDialog, remove, run } = useStore();
  const [filters, setFilters] = useState(NO_FILTERS);
  const shown = data.ideas.filter((i) => matches('ideas', i, filters)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <>
      <PageHeader title="Ideas & improvements" subtitle={count(data.ideas.length, 'idea')}>
        <button className="btn primary" onClick={() => setDialog({ mode: 'form', type: 'ideas' })}><Plus size={16} />New idea</button>
      </PageHeader>
      <Filters types={['ideas']} records={data.ideas} value={filters} onChange={setFilters} placeholder="Search ideas" />
      {shown.length === 0 ? (
        <Empty icon={Lightbulb} title={data.ideas.length ? 'No ideas match' : 'No ideas yet'}>
          <p>{data.ideas.length ? 'Try a different search.' : 'Park features you want to build later.'}</p>
        </Empty>
      ) : (
        <div className="grid">
          {shown.map((idea) => (
            <article key={idea.id} className="card idea">
              <button className="row-main" onClick={() => setDialog({ mode: 'view', type: 'ideas', id: idea.id })}>
                <span className="row-title">{idea.title}</span>
                {idea.description && <span className="clamp">{idea.description}</span>}
                <span className="row-sub"><span>{idea.category}</span><span>Added {formatDate(idea.dateAdded)}</span><Tags list={idea.tags} /></span>
              </button>
              <div className="meta"><Badge value={idea.priority} /><StatusSelect type="ideas" record={idea} /></div>
              <div className="card-foot">
                {data.tasks.some((t) => t.id === idea.taskId)
                  ? <button className="btn" onClick={() => setDialog({ mode: 'view', type: 'tasks', id: idea.taskId })}><Check size={16} />Open task</button>
                  : <button className="btn" onClick={() => run('POST', `/ideas/${idea.id}/convert`, {}, 'Task created from idea')}><ArrowRightCircle size={16} />Convert to task</button>}
                <span className="spacer" />
                <button className="icon-btn" aria-label={`Edit ${idea.title}`} onClick={() => setDialog({ mode: 'form', type: 'ideas', id: idea.id })}><Pencil size={16} /></button>
                <button className="icon-btn" aria-label={`Delete ${idea.title}`} onClick={() => remove('ideas', idea)}><Trash2 size={16} /></button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
