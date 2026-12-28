import { useState } from 'react';
import { Plus, ListTodo, Archive } from 'lucide-react';
import { PRIORITIES } from '../../shared/schema.js';
import { useStore } from '../store.jsx';
import { matches, count } from '../lib/utils.js';
import Filters, { NO_FILTERS } from '../components/Filters.jsx';
import TaskList from '../components/TaskList.jsx';
import { PageHeader, Empty } from '../components/ui.jsx';

const SORTS = {
  Newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  'Due date': (a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'),
  Priority: (a, b) => PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority),
  'Last updated': (a, b) => b.updatedAt.localeCompare(a.updatedAt),
};

export default function Tasks() {
  const { data, run, setDialog } = useStore();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sort, setSort] = useState('Newest');
  const [group, setGroup] = useState('');
  const [archived, setArchived] = useState(false);
  const pool = data.tasks.filter((t) => !!t.archived === archived);
  const shown = pool.filter((t) => matches('tasks', t, filters)).sort(SORTS[sort]);
  const groups = group ? [...new Set(shown.map((t) => t[group]))].map((g) => [g, shown.filter((t) => t[group] === g)]) : [['', shown]];
  const completed = data.tasks.filter((t) => t.status === 'Completed' && !t.archived).length;

  return (
    <>
      <PageHeader title="All tasks" subtitle={count(shown.length, 'task')}>
        {completed > 0 && !archived && (
          <button className="btn" onClick={() => run('POST', '/tasks/archive-completed', {}, `${count(completed, 'task')} archived`)}><Archive size={16} />Archive completed</button>
        )}
        <button className="btn primary" onClick={() => setDialog({ mode: 'form', type: 'tasks' })}><Plus size={16} />New task</button>
      </PageHeader>
      <Filters types={['tasks']} records={data.tasks} value={filters} onChange={setFilters} placeholder="Search tasks" />
      <div className="toolbar">
        <div className="chips" role="group" aria-label="Which tasks">
          <button className="chip" aria-pressed={!archived} onClick={() => setArchived(false)}>Active</button>
          <button className="chip" aria-pressed={archived} onClick={() => setArchived(true)}>Archived</button>
        </div>
        <label>Sort<select value={sort} onChange={(e) => setSort(e.target.value)}>{Object.keys(SORTS).map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Group<select value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">None</option><option value="status">Status</option><option value="category">Category</option><option value="priority">Priority</option>
        </select></label>
      </div>
      {shown.length === 0 ? (
        <Empty icon={ListTodo} title={pool.length ? 'No tasks match' : archived ? 'Nothing archived' : 'No tasks yet'}>
          <p>{pool.length ? 'Try a different search or clear the filters.' : archived ? 'Completed tasks you archive appear here.' : 'Add what you need to do next.'}</p>
        </Empty>
      ) : groups.map(([name, list]) => (
        <section key={name}>
          {name && <h3 className="group">{name} <span className="muted">{list.length}</span></h3>}
          <TaskList tasks={list} />
        </section>
      ))}
    </>
  );
}
