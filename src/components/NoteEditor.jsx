import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Pin, PinOff, Trash2, Heading2, Bold, Italic, List, ListOrdered, ListChecks, Code, SquareCode } from 'lucide-react';
import { useStore } from '../store.jsx';
import { formatDate, ago, count } from '../lib/utils.js';
import { renderMarkdown, toggleCheck } from '../lib/markdown.js';

const fromNote = (n) => ({ title: n.title, content: n.content, tags: n.tags.join(', ') });

export default function NoteEditor({ note }) {
  const { call, run, confirm } = useStore();
  const draftKey = `devnote.draft.${note.id}`;
  // A draft survives a closed tab or a stopped server.
  const [restored] = useState(() => {
    try {
      const d = JSON.parse(localStorage.getItem(draftKey));
      return d && d.base >= note.updatedAt ? d : null;
    } catch { return null; }
  });
  const [form, setForm] = useState(restored?.form ?? fromNote(note));
  const [status, setStatus] = useState('Saved');
  const [mode, setMode] = useState(() => (note.content && !restored ? 'preview' : 'write'));
  const area = useRef(null);
  const s = useRef({ form, pending: {}, timer: null, saving: false, deleted: false, base: note.updatedAt }).current;

  const save = async (options) => {
    clearTimeout(s.timer);
    if (s.saving || s.deleted || !Object.keys(s.pending).length) return;
    const body = s.pending;
    s.pending = {};
    s.saving = true;
    if ('title' in body && !body.title.trim()) body.title = 'Untitled note';
    try {
      const json = await call('PATCH', `/notes/${note.id}`, body, options);
      s.base = json.record.updatedAt;
      s.saving = false;
      if (Object.keys(s.pending).length) return save();
      try { localStorage.removeItem(draftKey); } catch { /* storage unavailable */ }
      setStatus('Saved');
    } catch (error) {
      s.saving = false;
      s.pending = { ...body, ...s.pending };
      setStatus(`Not saved. Retrying. ${error.message}`);
      s.timer = setTimeout(save, 4000);
    }
  };

  const change = (patch) => {
    s.form = { ...s.form, ...patch };
    Object.assign(s.pending, patch);
    setForm(s.form);
    setStatus('Saving…');
    try { localStorage.setItem(draftKey, JSON.stringify({ form: s.form, base: s.base })); } catch { /* storage full */ }
    clearTimeout(s.timer);
    s.timer = setTimeout(save, 700);
  };

  useEffect(() => {
    if (restored) change(restored.form);
    const leave = () => save({ keepalive: true });
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); save(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Show edits made on another device, unless there are unsaved ones here.
  useEffect(() => {
    if (note.updatedAt > s.base && !s.saving && !Object.keys(s.pending).length) {
      s.base = note.updatedAt;
      s.form = fromNote(note);
      setForm(s.form);
    }
  }, [note.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const html = useMemo(() => renderMarkdown(form.content), [form.content]);
  const words = form.content.match(/\S+/g)?.length ?? 0;
  const saveState = status === 'Saved' ? '' : status.startsWith('Not saved') ? 'bad' : 'busy';

  const edit = (start, end, text, selectFrom, selectTo) => {
    change({ content: form.content.slice(0, start) + text + form.content.slice(end) });
    requestAnimationFrame(() => { area.current.focus(); area.current.setSelectionRange(start + selectFrom, start + selectTo); });
  };
  const wrap = (mark, sample) => {
    const { selectionStart: a, selectionEnd: b } = area.current;
    const inner = form.content.slice(a, b) || sample;
    edit(a, b, mark + inner + mark, mark.length, mark.length + inner.length);
  };
  const prefix = (make) => {
    const { selectionStart: a, selectionEnd: b } = area.current;
    const start = form.content.lastIndexOf('\n', a - 1) + 1;
    const next = form.content.indexOf('\n', b);
    const end = next === -1 ? form.content.length : next;
    const text = form.content.slice(start, end).split('\n').map((line, i) => make(i) + line).join('\n');
    edit(start, end, text, text.length, text.length);
  };
  const codeBlock = () => {
    const { selectionStart: a, selectionEnd: b } = area.current;
    const inner = form.content.slice(a, b) || 'code';
    const lead = a && form.content[a - 1] !== '\n' ? '\n' : '';
    edit(a, b, `${lead}\`\`\`js\n${inner}\n\`\`\`\n`, lead.length + 6, lead.length + 6 + inner.length);
  };

  const tools = [
    ['Heading', Heading2, () => prefix(() => '## ')],
    ['Bold', Bold, () => wrap('**', 'bold')],
    ['Italic', Italic, () => wrap('*', 'italic')],
    ['Bulleted list', List, () => prefix(() => '- ')],
    ['Numbered list', ListOrdered, () => prefix((i) => `${i + 1}. `)],
    ['Checklist', ListChecks, () => prefix(() => '- [ ] ')],
    ['Inline code', Code, () => wrap('`', 'code')],
    ['Code block', SquareCode, codeBlock],
  ];

  const onPreviewClick = (e) => {
    if (e.target.type !== 'checkbox') return;
    const boxes = [...e.currentTarget.querySelectorAll('input[type=checkbox]')];
    change({ content: toggleCheck(form.content, boxes.indexOf(e.target)) });
  };

  const destroy = async () => {
    if (!(await confirm('Delete this note?', `"${form.title || 'Untitled note'}" will be permanently deleted.`))) return;
    s.deleted = true;
    clearTimeout(s.timer);
    if (await run('DELETE', `/notes/${note.id}`, {}, 'Note deleted')) {
      try { localStorage.removeItem(draftKey); } catch { /* storage unavailable */ }
      location.hash = '#/notes';
    } else s.deleted = false;
  };

  return (
    <div className="editor">
      <div className="editor-top">
        <a className="icon-btn back" href="#/notes" aria-label="Back to notes"><ArrowLeft size={20} /></a>
        <span className={`save-state ${saveState}`} role="status">{status}</span>
        <span className="spacer" />
        <button className="icon-btn" aria-label={note.pinned ? 'Unpin note' : 'Pin note'} aria-pressed={!!note.pinned}
          onClick={() => run('PATCH', `/notes/${note.id}`, { pinned: !note.pinned }).then((j) => { if (j) s.base = j.record.updatedAt; })}>
          {note.pinned ? <PinOff size={18} /> : <Pin size={18} />}
        </button>
        <button className="icon-btn" aria-label="Delete note" onClick={destroy}><Trash2 size={18} /></button>
      </div>
      <input className="note-title" value={form.title} onChange={(e) => change({ title: e.target.value })} placeholder="Note title" aria-label="Note title" maxLength={200} />
      <input className="note-tags" value={form.tags} onChange={(e) => change({ tags: e.target.value })} placeholder="Add tags, separated by commas" aria-label="Tags" />
      <p className="muted small-text">Created {formatDate(note.createdAt)}. Updated {ago(note.updatedAt)}.</p>
      <div className="editor-bar">
        <div className="chips" role="group" aria-label="Editor mode">
          {['write', 'preview', 'split'].map((m) => (
            <button key={m} className={`chip ${m}`} aria-pressed={mode === m} onClick={() => setMode(m)}>{m[0].toUpperCase() + m.slice(1)}</button>
          ))}
        </div>
        {mode !== 'preview' && (
          <div className="format">
            {tools.map(([label, Icon, action]) => <button key={label} className="icon-btn" title={label} aria-label={label} onClick={action}><Icon size={17} /></button>)}
          </div>
        )}
      </div>
      <div className={`panes ${mode}`}>
        {mode !== 'preview' && <textarea ref={area} value={form.content} onChange={(e) => change({ content: e.target.value })} aria-label="Note content" placeholder="Write in Markdown…" />}
        {mode !== 'write' && (form.content
          ? <div className="markdown" onClick={onPreviewClick} dangerouslySetInnerHTML={{ __html: html }} />
          : <p className="muted">Nothing to preview yet.</p>)}
      </div>
      <p className="editor-foot">{count(words, 'word')}</p>
    </div>
  );
}
