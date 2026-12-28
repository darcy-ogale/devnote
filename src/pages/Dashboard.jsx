import { useState } from 'react';
import { ListTodo, Clock, Loader, CheckCircle2, Bug, Plus, Flag } from 'lucide-react';
import { PRIORITIES, today } from '../../shared/schema.js';
import { useStore } from '../store.jsx';
import { openBug, formatDate, overdue, count } from '../lib/utils.js';
import { Badge, Empty } from '../components/ui.jsx';
import Calendar from '../components/Calendar.jsx';

export default function Dashboard() {
  const { data, run, setDialog } = useStore();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const { tasks, bugs, settings } = data;
  const done = tasks.filter((t) => t.status === 'Completed').length;
  const progress = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const open = tasks.filter((t) => t.status !== 'Completed' && !t.archived);
  const upcoming = [...open].sort((a, b) =>
    (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority)).slice(0, 5);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const late = open.filter(overdue).length;
  const dueToday = open.filter((t) => t.dueDate === today()).length;

  const add = async (e) => {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    if (await run('POST', '/tasks', { title }, 'Task added')) setTitle('');
    setBusy(false);
  };

  const stats = [
    ['Total tasks', tasks.length, ListTodo, 'tasks', 'plain'],
    ['Pending', tasks.filter((t) => ['Not Started', 'On Hold'].includes(t.status)).length, Clock, 'tasks', 'plain'],
    ['In progress', tasks.filter((t) => t.status === 'In Progress').length, Loader, 'tasks', 'blue'],
    ['Completed', done, CheckCircle2, 'tasks', 'green'],
    ['Open bugs', bugs.filter(openBug).length, Bug, 'bugs', 'red'],
  ];
  const ring = 2 * Math.PI * 42;
  const rows = (list, side) => (
    <ul className="mini">
      {list.map((t) => (
        <li key={t.id}><button onClick={() => setDialog({ mode: 'view', type: 'tasks', id: t.id })}>
          <span className="grow"><span className="mini-title">{t.title}<Badge value={t.priority} /></span><small className={overdue(t) ? 'late' : ''}>{side(t)}</small></span>
        </button></li>
      ))}
    </ul>
  );

  return (
    <>
      <section className="hero">
        <div>
          <h1>{greeting}{settings.ownerName && `, ${settings.ownerName}`}</h1>
          <p>{late ? `${count(late, 'task')} overdue. ` : ''}{dueToday ? `${count(dueToday, 'task')} due today.` : `${count(open.length, 'task')} open.`}</p>
        </div>
        <div className="ring" role="progressbar" aria-label="Task completion" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="42" />
            {progress > 0 && <circle cx="50" cy="50" r="42" strokeDasharray={`${(ring * progress) / 100} ${ring}`} />}
          </svg>
          <strong>{progress}%</strong><span>done</span>
        </div>
        <form className="quick-add" onSubmit={add}>
          <Plus size={18} />
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task" aria-label="New task title" maxLength={200} />
          <button className="btn primary" disabled={!title.trim() || busy}>Add</button>
        </form>
      </section>

      {data.tasks.length + data.bugs.length + data.notes.length + data.ideas.length + data.updates.length === 0 && (
        <div className="banner">
          <p>Your workspace is empty. Add your first task above, or load a few examples you can remove later.</p>
          <button className="btn" onClick={() => run('POST', '/sample', {}, 'Examples loaded')}>Load examples</button>
        </div>
      )}

      <div className="stats">
        {stats.map(([label, value, Icon, to, tone]) => (
          <a key={label} href={`#/${to}`} className={`stat ${tone}`}>
            <span className="stat-icon"><Icon size={19} /></span><strong>{value}</strong><span className="stat-label">{label}</span>
          </a>
        ))}
      </div>

      <div className="columns">
        <section className="card wide">
          <h2><Flag size={17} />Upcoming priorities</h2>
          {upcoming.length ? rows(upcoming, (t) => (t.dueDate ? `${overdue(t) ? 'Overdue' : 'Due'} ${formatDate(t.dueDate)}` : t.status))
            : <Empty icon={Flag} title="Nothing coming up" />}
        </section>
        <Calendar />
      </div>
    </>
  );
}
