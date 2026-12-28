import { SCHEMAS } from '../../shared/schema.js';
import { useStore } from '../store.jsx';
import { slug } from '../lib/utils.js';

export const Badge = ({ value }) => (value ? <span className={`badge tone-${slug(value)}`}>{value}</span> : null);

export const Tags = ({ list = [] }) => list.map((t) => <span key={t} className="tag">#{t}</span>);

export function StatusSelect({ type, record }) {
  const { run } = useStore();
  const options = SCHEMAS[type].fields.find((f) => f.name === 'status').options;
  return (
    <select className={`status tone-${slug(record.status)}`} aria-label={`Status of ${record.title}`} value={record.status}
      onChange={(e) => run('PATCH', `/${type}/${record.id}`, { status: e.target.value }, `Marked ${e.target.value}`)}>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );
}

export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      <Icon size={28} strokeWidth={1.5} />
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="page-head">
      <div><h1>{title}</h1>{subtitle && <p className="muted">{subtitle}</p>}</div>
      <div className="actions">{children}</div>
    </div>
  );
}
