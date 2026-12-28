import { useEffect, useLayoutEffect, useState } from 'react';
import {
  LayoutDashboard, ListTodo, Flame, Bug, History, Lightbulb, NotebookPen, Settings as Cog, Database,
  Search, Plus, Menu, Moon, Sun, X,
} from 'lucide-react';
import { useStore } from './store.jsx';
import { openBug } from './lib/utils.js';
import RecordDialog from './components/RecordDialog.jsx';
import SearchDialog from './components/SearchDialog.jsx';
import LoginPage, { SessionEnded } from './components/Login.jsx';
import Waves from './components/Waves.jsx';
import Logo from './components/Logo.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Tasks from './pages/Tasks.jsx';
import Priorities from './pages/Priorities.jsx';
import Bugs from './pages/Bugs.jsx';
import Updates from './pages/Updates.jsx';
import Ideas from './pages/Ideas.jsx';
import Notes from './pages/Notes.jsx';
import { Settings, DataManagement } from './pages/System.jsx';

const NAV = [
  ['Workspace', [['dashboard', 'Dashboard', LayoutDashboard], ['tasks', 'All Tasks', ListTodo], ['priorities', 'My Priorities', Flame]]],
  ['Development', [['bugs', 'Bug Tracker', Bug], ['updates', 'Updates & Changelog', History], ['ideas', 'Ideas & Improvements', Lightbulb], ['notes', 'Coding Notes', NotebookPen]]],
  ['System', [['settings', 'Settings', Cog], ['data', 'Data Management', Database]]],
];
const PAGES = { dashboard: Dashboard, tasks: Tasks, priorities: Priorities, bugs: Bugs, updates: Updates, ideas: Ideas, notes: Notes, settings: Settings, data: DataManagement };

function useRoute() {
  const read = () => location.hash.replace(/^#\//, '').split('/');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const change = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  return route;
}

/** What a sign-in link or a Google/GitHub visit came back with, from the address bar. */
function returnNotice(query) {
  if (query.get('auth') === 'link') return 'Open the link in the same browser where you asked for it. If you were confirming your email, that is done: log in below.';
  if (query.get('auth') === 'error') return `That did not work: ${query.get('message')}`;
  return null;
}

export default function App() {
  const [returned] = useState(() => new URLSearchParams(location.search));
  const [resetting, setResetting] = useState(returned.get('auth') === 'reset');
  const leaveReturn = () => history.replaceState(null, '', location.pathname + location.hash);
  // Kept in the address bar only while a new password is still to be chosen, so a reload keeps the screen.
  useEffect(() => { if (returned.has('auth') && returned.get('auth') !== 'reset') leaveReturn(); }, [returned]);
  const { data, loadError, load, run, setDialog, signedOut, setSignedOut, entered } = useStore();
  const [loginDelayDone, setLoginDelayDone] = useState(false);
  useEffect(() => {
    if (!entered || !data) { setLoginDelayDone(false); return; }
    const timer = setTimeout(() => setLoginDelayDone(true), 2000);
    return () => clearTimeout(timer);
  }, [entered, data]);
  // The loading screen is written into index.html, so it is up before any of this has downloaded. The app
  // only shows and hides it, and mentions the workspace only to someone who has just logged in.
  const loading = (!data && !signedOut && !loadError) || (entered && data && !loginDelayDone);
  useLayoutEffect(() => {
    document.getElementById('splash').hidden = !loading;
    document.getElementById('splash-text').hidden = !entered;
    document.getElementById('splash-logo').hidden = entered;
    document.querySelector('#splash .splash-spinner').hidden = entered;
  }, [loading, entered]);
  const [page = 'dashboard', param] = useRoute();
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const current = PAGES[page] ? page : 'dashboard';
  const Page = PAGES[current];
  const name = data?.settings.workspaceName || 'DEVNOTE';
  const title = name === 'DEVNOTE' ? 'devnote' : name;

  useEffect(() => { setDrawer(false); }, [page, param]);
  useEffect(() => { document.title = title; }, [title]);
  useEffect(() => {
    const key = (e) => {
      if (document.querySelector('dialog[open]') || !data) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); }
      else if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'n') { e.preventDefault(); setDialog({ mode: 'form', type: 'tasks' }); }
      else if (e.key === 'Escape') setDrawer(false);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [data, setDialog]);

  if (!data && signedOut) return <LoginPage notice={returnNotice(returned)} />;
  if (data && resetting) return <LoginPage start="reset" onDone={() => { leaveReturn(); setResetting(false); }} />;

  if (!data) {
    if (loading) return null;
    return (
      <div className="boot">
        <Waves />
        <h1>Can't load your workspace</h1>
        <p>{loadError}</p>
        <button className="btn primary" onClick={load}>Try again</button>
      </div>
    );
  }

  const badges = {
    tasks: data.tasks.filter((t) => !t.archived && t.status !== 'Completed').length,
    bugs: data.bugs.filter(openBug).length,
  };
  const dark = data.settings.theme === 'dark';
  const link = ([id, label, Icon]) => (
    <a key={id} href={`#/${id}`} className="nav-link" aria-current={current === id ? 'page' : undefined} title={label}>
      <Icon size={18} /><span>{label}</span>{badges[id] > 0 && <em>{badges[id]}</em>}
    </a>
  );

  return (
    <div className={`app ${drawer ? 'drawer-open' : ''}`}>
      <Waves />
      <aside className="sidebar">
        <div className="brand">
          <Logo name={name} />
          <button className="icon-btn close-drawer" aria-label="Close menu" onClick={() => setDrawer(false)}><X size={20} /></button>
        </div>
        <nav aria-label="Main" onClick={() => setDrawer(false)}>
          {NAV.map(([group, items]) => <div key={group}><h4>{group}</h4>{items.map(link)}</div>)}
        </nav>
      </aside>
      <div className="scrim" onClick={() => setDrawer(false)} />

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" aria-label="Open menu" onClick={() => setDrawer(true)}><Menu size={22} /></button>
          <span className="mobile-brand"><Logo name={name} /></span>
          <button className="search-trigger" onClick={() => setSearch(true)} aria-label="Search everything">
            <Search size={17} /><span>Search everything</span><kbd>Ctrl K</kbd>
          </button>
          <button className="icon-btn" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => run('PATCH', '/settings', { theme: dark ? 'light' : 'dark' })}>
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <button className="btn quick-bug" onClick={() => setDialog({ mode: 'form', type: 'bugs' })}><Bug size={16} />Quick bug</button>
          <button className="btn primary quick-task" aria-label="Quick add task" onClick={() => setDialog({ mode: 'form', type: 'tasks' })}><Plus size={17} /><span>Quick task</span></button>
        </header>
        <main className="content" key={current}><Page param={param} /></main>
      </div>

      <nav className="bottom-nav" aria-label="Primary">
        {[['dashboard', 'Home', LayoutDashboard], ['tasks', 'Tasks', ListTodo], ['bugs', 'Bugs', Bug], ['notes', 'Notes', NotebookPen]].map(link)}
        <button className="nav-link" onClick={() => setDrawer(true)}><Menu size={18} /><span>More</span></button>
      </nav>

      <RecordDialog />
      {search && <SearchDialog onClose={() => setSearch(false)} />}
      {signedOut && <SessionEnded onClose={() => setSignedOut(false)} />}
    </div>
  );
}
