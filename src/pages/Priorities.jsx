import { Flame } from 'lucide-react';
import { PRIORITIES, today } from '../../shared/schema.js';
import { useStore } from '../store.jsx';
import TaskList from '../components/TaskList.jsx';
import { PageHeader, Empty } from '../components/ui.jsx';

export default function Priorities() {
  const { data } = useStore();
  const week = new Date(Date.parse(today()) + 7 * 86400000).toISOString().slice(0, 10);
  let rest = data.tasks.filter((t) => t.status !== 'Completed' && !t.archived)
    .sort((a, b) => PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const take = (test) => { const yes = rest.filter(test); rest = rest.filter((t) => !test(t)); return yes; };
  // Each task appears once, in the first group it fits.
  const groups = [
    ['Overdue', take((t) => t.dueDate && t.dueDate < today())],
    ['Due in the next 7 days', take((t) => t.dueDate && t.dueDate <= week)],
    ['Urgent and high priority', take((t) => ['Urgent', 'High'].includes(t.priority))],
    ['In progress', take((t) => t.status === 'In Progress')],
  ].filter(([, list]) => list.length);

  return (
    <>
      <PageHeader title="My priorities" subtitle="What needs your attention first" />
      {groups.length === 0 && <Empty icon={Flame} title="Nothing urgent"><p>Tasks that are overdue, due this week, high priority or in progress show up here.</p></Empty>}
      {groups.map(([name, list]) => (
        <section key={name}>
          <h3 className="group">{name} <span className="muted">{list.length}</span></h3>
          <TaskList tasks={list} />
        </section>
      ))}
    </>
  );
}
