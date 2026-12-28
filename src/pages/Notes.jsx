import { useEffect, useState, useRef } from 'react';
import { Plus, NotebookPen, Pin } from 'lucide-react';
import { useStore } from '../store.jsx';
import { matches, ago, notePreview } from '../lib/utils.js';
import Filters, { NO_FILTERS } from '../components/Filters.jsx';
import NoteEditor from '../components/NoteEditor.jsx';
import { Empty, Tags } from '../components/ui.jsx';

export default function Notes({ param }) {
  const { data, run } = useStore();
  const [filters, setFilters] = useState(NO_FILTERS);
  const note = data.notes.find((n) => n.id === param);
  const shown = data.notes.filter((n) => matches('notes', n, filters)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const pinned = shown.filter((n) => n.pinned);
  const recent = data.notes.filter((n) => n.viewedAt).sort((a, b) => b.viewedAt.localeCompare(a.viewedAt)).slice(0, 4);

  const id = note?.id;
  useEffect(() => { if (id) run('POST', `/notes/${id}/view`, {}); }, [id, run]);

  const creating = useRef(false);
  const create = async () => {
    if (creating.current) return; // a second tap while the first is saving
    creating.current = true;
    const json = await run('POST', '/notes', { title: 'Untitled note' });
    creating.current = false;
    if (json) { setFilters(NO_FILTERS); location.hash = `#/notes/${json.record.id}`; }
  };

  const item = (n) => (
    <li key={n.id}>
      <a href={`#/notes/${n.id}`} aria-current={n.id === param ? 'page' : undefined}>
        <span className="row-title">{n.pinned && <Pin size={13} />}{n.title}</span>
        <span className="clamp">{notePreview(n.content)}</span>
        <span className="row-sub"><span>{ago(n.updatedAt)}</span><Tags list={n.tags} /></span>
      </a>
    </li>
  );

  return (
    <div className={`notes ${note ? 'has-note' : ''}`}>
      <section className="note-list">
        <div className="page-head">
          <h1>Coding notes</h1>
          <button className="btn primary" onClick={create}><Plus size={16} />New note</button>
        </div>
        <Filters types={['notes']} records={data.notes} value={filters} onChange={setFilters} placeholder="Search notes" />
        {recent.length > 0 && !filters.q && (
          <div className="recent"><h4>Recently viewed</h4><div>{recent.map((n) => <a key={n.id} className="chip" href={`#/notes/${n.id}`}>{n.title}</a>)}</div></div>
        )}
        {pinned.length > 0 && <><h4>Pinned</h4><ul>{pinned.map(item)}</ul><h4>All notes</h4></>}
        <ul>{shown.filter((n) => !n.pinned).map(item)}</ul>
        {shown.length === 0 && <Empty icon={NotebookPen} title={data.notes.length ? 'No notes match' : 'No notes yet'}><p>{data.notes.length ? 'Try a different search.' : 'Keep snippets, reminders and decisions here.'}</p></Empty>}
      </section>
      <section className="note-pane">
        {note ? <NoteEditor key={note.id} note={note} /> : <Empty icon={NotebookPen} title="Pick a note or start a new one" />}
      </section>
    </div>
  );
}
