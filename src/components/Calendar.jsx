import { useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { today } from '../../shared/schema.js';
import { holidaysIn, isAnnounced } from '../lib/holidays.js';
import { useStore } from '../store.jsx';
import { count } from '../lib/utils.js';
import { Badge } from './ui.jsx';

const KINDS = { regular: 'Regular holiday', special: 'Special non-working day', working: 'Special working day' };
const LEGEND = { regular: 'Regular', special: 'Special non-working', working: 'Special working', task: 'Task due' };
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = (n) => String(n).padStart(2, '0');
const words = (date, options) => new Date(`${date}T00:00:00`).toLocaleDateString(undefined, options);

/** A month at a time: Philippine holidays, and the open tasks due on each day. */
export default function Calendar() {
  const { data, setDialog } = useStore();
  const now = today();
  const [shown, setShown] = useState(now.slice(0, 7)); // YYYY-MM
  const [picked, setPicked] = useState(''); // YYYY-MM-DD, or none for the whole month
  const [expanded, setExpanded] = useState(() => !window.matchMedia('(max-width: 767px)').matches);

  const [year, month] = shown.split('-').map(Number);
  const blanks = new Date(year, month - 1, 1).getDay();
  const days = Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => `${shown}-${pad(i + 1)}`);
  const holidays = holidaysIn(year).filter((h) => h.date.startsWith(shown));
  const on = (date) => holidays.filter((h) => h.date === date);
  const due = (date) => data.tasks.filter((t) => t.dueDate === date && t.status !== 'Completed' && !t.archived);

  const show = (month_, date = '') => { setShown(month_); setPicked(date); };
  const move = (by) => {
    const next = new Date(year, month - 1 + by, 1);
    show(`${next.getFullYear()}-${pad(next.getMonth() + 1)}`);
  };

  const listed = picked ? on(picked) : holidays;
  const tasks = picked ? due(picked) : [];

  return (
    <section className="card wide calendar">
      <div className="cal-top">
        <h2><CalendarDays size={17} />Calendar</h2>
        <div className="cal-actions">
          <button type="button" className="btn cal-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Hide calendar' : 'Show calendar'}<ChevronDown size={16} />
          </button>
        </div>
      </div>
      <div className="cal-body" hidden={!expanded}>
        <div className="cal-sheet">
          <div className="cal-month">
            <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={19} /></button>
            <strong aria-live="polite">{words(`${shown}-01`, { month: 'long', year: 'numeric' })}</strong>
            <button type="button" className="icon-btn" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={19} /></button>
          </div>

          <div className="cal-grid">
            {WEEK.map((day) => <abbr key={day} title={day}>{day.slice(0, 2)}</abbr>)}
            {Array.from({ length: blanks }, (_, i) => <span key={i} />)}
            {days.map((date) => {
              const found = on(date);
              const waiting = due(date).length;
              // A day off colours its square. A special working day only gets a dot.
              const off = ['regular', 'special'].find((kind) => found.some((h) => h.kind === kind));
              return (
                <button type="button" key={date} className={`cal-day ${off ?? ''}`} onClick={() => setPicked(picked === date ? '' : date)}
                  aria-pressed={picked === date} aria-current={date === now ? 'date' : undefined}
                  aria-label={[words(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
                    ...found.map((h) => h.name), waiting && `${count(waiting, 'task')} due`].filter(Boolean).join(', ')}>
                  {Number(date.slice(8))}
                  <span className="cal-dots">
                    {found.map((h) => <i key={h.name} className={`dot ${h.kind}`} />)}
                    {waiting > 0 && <i className="dot task" />}
                  </span>
                </button>
              );
            })}
            {Array.from({ length: 42 - blanks - days.length }, (_, i) => <span key={`end-${i}`} />)}
          </div>
          <div className="cal-legend" aria-hidden="true">
            {Object.entries(LEGEND).map(([kind, label]) => <span key={kind}><i className={`dot ${kind}`} />{label}</span>)}
          </div>
        </div>
        <div className="cal-list">
          <div className="cal-top">
            <h3>{picked ? words(picked, { weekday: 'long', month: 'long', day: 'numeric' }) : `Holidays in ${words(`${shown}-01`, { month: 'long' })}`}</h3>
            {picked && <button type="button" className="btn" onClick={() => setPicked('')}>Whole month</button>}
          </div>
          <ul>
            {listed.map((h) => (
              <li key={h.date + h.name}>
                <time dateTime={h.date}><b>{Number(h.date.slice(8))}</b><small>{words(h.date, { weekday: 'short' })}</small></time>
                <span className="grow">
                  <span className="name">{h.name}</span>
                  <small>{KINDS[h.kind]}{h.tentative && '. Expected, not yet announced'}</small>
                </span>
                <i className={`dot ${h.kind}`} />
              </li>
            ))}
            {tasks.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => setDialog({ mode: 'view', type: 'tasks', id: t.id })}>
                  <span className="grow">{t.title}<small>Task due</small></span>
                  <Badge value={t.priority} />
                </button>
              </li>
            ))}
          </ul>
          {!listed.length && !tasks.length && <p className="hint">{picked ? 'Nothing on this day.' : 'No holidays this month.'}</p>}
          {!isAnnounced(year) && <p className="hint">The official holiday list is in devnote for 2026 and 2027 only.</p>}
        </div>
      </div>
    </section>
  );
}
