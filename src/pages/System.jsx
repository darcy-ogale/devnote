import { useRef, useState } from 'react';
import { Download, Upload, Sparkles, Eraser, Archive, Trash2, LogOut } from 'lucide-react';
import { TYPES, today } from '../../shared/schema.js';
import { request } from '../lib/api.js';
import { useStore } from '../store.jsx';
import { TYPE_LABEL, count } from '../lib/utils.js';
import { PageHeader } from '../components/ui.jsx';

export function Settings() {
  const { data, run, user, logout } = useStore();
  const [form, setForm] = useState(data.settings);
  const save = (e) => { e.preventDefault(); run('PATCH', '/settings', form, 'Settings saved'); };
  return (
    <>
      <PageHeader title="Settings" />
      <form className="card stack" onSubmit={save}>
        <div className="field"><label htmlFor="ws">Workspace name</label>
          <input id="ws" maxLength={40} value={form.workspaceName} onChange={(e) => setForm({ ...form, workspaceName: e.target.value })} /></div>
        <div className="field"><label htmlFor="owner">Your name (used in the welcome message)</label>
          <input id="owner" maxLength={40} value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} /></div>
        <div className="field"><label htmlFor="theme">Theme</label>
          <select id="theme" value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value })}>
            <option value="light">Light</option><option value="dark">Dark</option>
          </select></div>
        <div><button className="btn primary">Save settings</button></div>
      </form>
      <section className="card">
        <h2>Keyboard shortcuts</h2>
        <p><kbd>Ctrl K</kbd> or <kbd>⌘ K</kbd> search everything</p>
        <p><kbd>N</kbd> new task</p>
        <p><kbd>Ctrl Enter</kbd> save an open form</p>
        <p><kbd>Esc</kbd> close a window</p>
      </section>
      <section className="card">
        <h2>Account</h2>
        <p className="muted">Logged in as {user?.email}</p>
        <div><button className="btn" onClick={logout}><LogOut size={16} />Log out</button></div>
      </section>
    </>
  );
}

export function DataManagement() {
  const { data, run, confirm, toast, setSignedOut } = useStore();
  const file = useRef(null);
  const [mode, setMode] = useState('merge');
  const hasSample = TYPES.some((t) => data[t].some((r) => r.sample));

  /** Reads everything fresh and hands it to the browser as a file to download. */
  const exportData = async () => {
    try {
      const contents = JSON.stringify(await request('GET', '/export'));
      const href = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
      Object.assign(document.createElement('a'), { href, download: `devnote-${today()}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(href), 10000);
    } catch (error) {
      if (error.status === 401) setSignedOut(true);
      else toast(error.message, 'error');
    }
  };

  const importFile = async (e) => {
    const chosen = e.target.files[0];
    e.target.value = '';
    if (!chosen) return;
    let parsed;
    try { parsed = JSON.parse(await chosen.text()); } catch { return toast('That file is not valid JSON.', 'error'); }
    if (mode === 'replace' && !(await confirm('Replace all data?', 'Everything in the workspace will be replaced by the file. A backup of the current data is kept in your database.', 'Replace'))) return;
    run('POST', '/import', { file: parsed, mode }, 'Data imported');
  };

  return (
    <>
      <PageHeader title="Data management" subtitle="Your data is stored in your Supabase project" />
      <section className="card">
        <h2>In this workspace</h2>
        <div className="counts">{TYPES.map((t) => <div key={t}><strong>{data[t].length}</strong>{count(data[t].length, TYPE_LABEL[t]).replace(/^\d+ /, '')}</div>)}</div>
      </section>
      <section className="card">
        <h2>Export</h2>
        <p className="muted">Download everything as one JSON file.</p>
        <button className="btn primary" onClick={exportData}><Download size={16} />Export to JSON</button>
      </section>
      <section className="card">
        <h2>Import</h2>
        <p className="muted">Load a file you exported earlier.</p>
        <div className="actions">
          <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Import mode">
            <option value="merge">Add to current data</option><option value="replace">Replace current data</option>
          </select>
          <button className="btn" onClick={() => file.current.click()}><Upload size={16} />Choose file</button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={importFile} />
        </div>
      </section>
      <section className="card">
        <h2>Cleanup and examples</h2>
        <div className="actions">
          {hasSample
            ? <button className="btn" onClick={() => run('DELETE', '/sample', {}, 'Examples removed')}><Eraser size={16} />Remove examples</button>
            : <button className="btn" onClick={() => run('POST', '/sample', {}, 'Examples loaded')}><Sparkles size={16} />Load examples</button>}
          <button className="btn" onClick={() => run('POST', '/tasks/archive-completed', {}, 'Completed tasks archived')}><Archive size={16} />Archive completed tasks</button>
          <button className="btn danger-text" onClick={async () => {
            if (await confirm('Delete everything?', 'All tasks, bugs, updates, ideas and notes will be deleted. A backup is kept in your database.', 'Delete everything')) run('DELETE', '/all', {}, 'Workspace cleared');
          }}><Trash2 size={16} />Delete all data</button>
        </div>
      </section>
    </>
  );
}
