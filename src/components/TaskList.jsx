import { CalendarDays } from 'lucide-react';
import { useStore } from '../store.jsx';
import { formatDate, overdue, slug } from '../lib/utils.js';
import { Badge, StatusSelect, Tags } from './ui.jsx';

export default function TaskList({ tasks }) {
  const { setDialog, run } = useStore();
  return (
    <ul className="list">
      {tasks.map((t) => (
        <li key={t.id} className={`row pri-${slug(t.priority)} ${t.status === 'Completed' ? 'done' : ''}`}>
          <label className="check-hit">
            <input type="checkbox" aria-label={`Completed: ${t.title}`} checked={t.status === 'Completed'}
              onChange={(e) => run('PATCH', `/tasks/${t.id}`, { status: e.target.checked ? 'Completed' : 'Not Started' }, e.target.checked ? 'Task completed' : 'Task reopened')} />
          </label>
          <button className="row-main" onClick={() => setDialog({ mode: 'view', type: 'tasks', id: t.id })}>
            <span className="row-title">{t.title}</span>
            <span className="row-sub">
              <span>{t.category}</span>
              {t.dueDate && <span className={overdue(t) ? 'late' : ''}><CalendarDays size={13} />{overdue(t) ? 'Overdue ' : 'Due '}{formatDate(t.dueDate)}</span>}
              <Tags list={t.tags} />
              {t.archived && <span>Archived</span>}
            </span>
          </button>
          <div className="row-side"><Badge value={t.priority} /><StatusSelect type="tasks" record={t} /></div>
        </li>
      ))}
    </ul>
  );
}
