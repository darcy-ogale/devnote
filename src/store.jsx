import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { request } from './lib/api.js';
import Modal from './components/Modal.jsx';

const Store = createContext(null);
export const useStore = () => useContext(Store);

/** `data` with the fields of a PATCH applied, so the screen does not wait for the network. */
function patched(data, url, body) {
  if (url === '/settings') return { ...data, settings: { ...data.settings, ...body } };
  const [, type, id] = url.split('/');
  return { ...data, [type]: data[type].map((r) => (r.id === id ? { ...r, ...body } : r)) };
}

/** A function that puts back the values a PATCH is about to replace. */
function revert(data, url, body) {
  const [, type, id] = url.split('/');
  const old = url === '/settings' ? data.settings : data[type].find((r) => r.id === id);
  const values = Object.fromEntries(Object.keys(body).map((key) => [key, old?.[key]]));
  return (current) => patched(current, url, values);
}

export function StoreProvider({ children }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const [entered, setEntered] = useState(false); // logged in during this visit, not merely opened the app
  const [user, setUser] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [question, setQuestion] = useState(null);
  const [dialog, setDialog] = useState(null); // { mode: 'form' | 'view', type, id?, preset? }
  const sent = useRef(0);
  const applied = useRef(0);
  const pending = useRef([]); // changes shown on screen but not yet confirmed by the server
  const latest = useRef(data);
  latest.current = data;

  const toast = useCallback((message, kind = 'ok') => {
    const id = Math.random();
    setToasts((list) => [...list.slice(-2), { id, message, kind }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), kind === 'ok' ? 2800 : 6000);
  }, []);

  /** Every response carries the latest data. Late, older responses are ignored. */
  const call = useCallback(async function send(method, url, body, options) {
    const order = ++sent.current;
    let json;
    try {
      json = await request(method, url, body, options);
    } catch (error) {
      if (error.status === 401) setSignedOut(true);
      throw error;
    }
    if (order > applied.current) {
      applied.current = order;
      setData(pending.current.reduce((d, change) => change(d), json.data));
      setUser(json.user);
      setSignedOut(false);
    } else if (method !== 'GET') {
      // Answers arrived out of order, so ask again to be sure this change is on screen.
      send('GET', '/data').catch(() => {});
    }
    return json;
  }, []);

  const run = useCallback(async (method, url, body, success) => {
    let change;
    let undo;
    if (method === 'PATCH') {
      change = (d) => patched(d, url, body);
      undo = revert(latest.current, url, body);
      pending.current.push(change);
      setData(change);
    }
    const settle = () => { pending.current = pending.current.filter((c) => c !== change); };
    try {
      const json = await call(method, url, body);
      settle();
      if (success) toast(success);
      return json;
    } catch (error) {
      settle();
      if (undo) setData(undo);
      if (error.status !== 401) toast(error.message, 'error');
      return null;
    }
  }, [call, toast]);

  const load = useCallback(() => {
    setLoadError('');
    call('GET', '/data').catch((e) => { if (e.status !== 401) setLoadError(e.message); });
  }, [call]);

  useEffect(() => {
    load();
    // Pick up changes made on another device when you come back to this one.
    const refresh = () => document.visibilityState === 'visible' && call('GET', '/data').catch(() => {});
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [load, call]);

  const lastUser = useRef(null);
  lastUser.current = user ?? lastUser.current;

  /** Shows the workspace of whoever just logged in. */
  const enter = useCallback((email) => {
    // Someone else logging in after a session ended must not inherit what was on screen.
    const before = lastUser.current?.email;
    if (latest.current && before && before.toLowerCase() !== email.trim().toLowerCase()) return window.location.reload();
    setSignedOut(false);
    setEntered(true);
    load();
  }, [load]);

  const login = useCallback(async (email, password, remember) => {
    await request('POST', '/auth/login', { email, password, remember });
    enter(email);
  }, [enter]);

  const signup = useCallback(async (email, password, remember) => {
    const answer = await request('POST', '/auth/signup', { email, password, remember });
    if (!answer.confirm) enter(email);
    return answer;
  }, [enter]);

  const forgot = useCallback((email) => request('POST', '/auth/forgot', { email }), []);
  const resend = useCallback((email) => request('POST', '/auth/resend', { email }), []);
  const updatePassword = useCallback((password) => request('POST', '/auth/password', { password }), []);

  const oauth = useCallback(async (provider, remember, newTab) => {
    // The tab is opened before asking the server, or the browser would block it as a pop-up.
    const tab = newTab ? window.open('', '_blank') : null;
    try {
      const { url } = await request('POST', '/auth/oauth', { provider, remember });
      if (tab) tab.location = url;
      else window.location.assign(url);
    } catch (error) {
      tab?.close();
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await request('POST', '/auth/logout', {});
      lastUser.current = null;
      setUser(null);
      setData(null);
      setDialog(null);
      setSignedOut(true);
    } catch (error) {
      toast(error.message, 'error');
    }
  }, [toast]);

  const theme = data?.settings.theme;
  useEffect(() => {
    if (!theme) return;
    document.documentElement.dataset.theme = theme;
    // The colour of the phone's status bar when devnote is installed
    document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#1a1630' : '#fcf6ff';
  }, [theme]);

  const confirm = useCallback((title, message, action = 'Delete') =>
    new Promise((resolve) => setQuestion({ title, message, action, resolve })), []);
  const answer = (value) => { question.resolve(value); setQuestion(null); };

  const remove = useCallback(async (type, record) => {
    const yes = await confirm('Delete this item?', `"${record.title}" will be permanently deleted.`);
    return yes ? run('DELETE', `/${type}/${record.id}`, {}, 'Deleted') : null;
  }, [confirm, run]);

  const value = {
    data, loadError, load, call, run, toast, confirm, remove, dialog, setDialog,
    signedOut, setSignedOut, entered, user, login, signup, forgot, resend, updatePassword, oauth, logout,
  };

  return (
    <Store.Provider value={value}>
      {children}
      {question && (
        <Modal title={question.title} onClose={() => answer(false)} small
          footer={<>
            <button className="btn" onClick={() => answer(false)}>Cancel</button>
            <button className="btn danger" onClick={() => answer(true)}>{question.action}</button>
          </>}>
          <p>{question.message}</p>
        </Modal>
      )}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.kind === 'ok' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}{t.message}
          </div>
        ))}
      </div>
    </Store.Provider>
  );
}
