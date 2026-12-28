import { useEffect, useRef, useState } from 'react';
import { ArrowBigUp, CircleAlert, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useStore } from '../store.jsx';
import Waves from './Waves.jsx';
import Logo from './Logo.jsx';
import Modal from './Modal.jsx';

const Google = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
  </svg>
);
const GitHub = () => (
  <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="currentColor">
    <path d="M12 .3C5.37.3 0 5.67 0 12.3c0 5.3 3.44 9.8 8.2 11.39.6.11.82-.26.82-.58v-2.04c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.14-.3-.54-1.52.1-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.65 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.8 5.62-5.48 5.92.42.36.81 1.1.81 2.22v3.29c0 .32.21.69.82.58A12 12 0 0 0 24 12.3C24 5.67 18.63.3 12 .3z" />
  </svg>
);

// Focus the first box where there is a keyboard. On phones it would cover the screen uninvited.
function useAutofocus() {
  const ref = useRef(null);
  useEffect(() => { if (window.matchMedia('(pointer: fine)').matches) ref.current?.focus(); }, []);
  return ref;
}

/** Runs a form action, showing that it is working and what went wrong. */
function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = async (action) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try { await action(); } catch (failure) { setError(failure); }
    setBusy(false);
  };
  return { busy, error, run, clear: () => setError(null) };
}

/** What went wrong, as a small popup pointing at the box it is about. */
const Tip = ({ error }) => (error ? <p className="tip" role="alert"><CircleAlert size={14} />{error.message}</p> : null);

/** A message about the address belongs at the email box, anything else at the password. */
const aboutEmail = (error) => Boolean(error) && /email/i.test(error.message) && !/password/i.test(error.message);

function EmailField({ value, onChange, error, inputRef, id = 'email' }) {
  return (
    <div className="field">
      <label htmlFor={id}>Email address</label>
      <div className={`ibox ${error ? 'invalid' : ''}`}>
        <Mail size={17} />
        <input ref={inputRef} id={id} type="email" name="email" autoComplete="email" placeholder="Enter your email"
          autoCapitalize="none" spellCheck="false" value={value} onChange={(e) => onChange(e.target.value)} />
        <Tip error={error} />
      </div>
    </div>
  );
}

function PasswordField({ label = 'Password', fresh, value, onChange, error, hint, inputRef, id = 'password' }) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const watchCapsLock = (e) => setCapsLock(Boolean(e.getModifierState?.('CapsLock')));
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={`ibox ${error ? 'invalid' : ''}`}>
        <Lock size={17} />
        <input ref={inputRef} id={id} type={visible ? 'text' : 'password'} name="password"
          autoComplete={fresh ? 'new-password' : 'current-password'} placeholder="••••••••" autoCapitalize="none" spellCheck="false"
          value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={watchCapsLock} onKeyUp={watchCapsLock} />
        <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        <Tip error={error} />
      </div>
      {capsLock && <p className="caps"><ArrowBigUp size={15} />Caps Lock is on</p>}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

const Problem = ({ error }) => (error ? <p className="error" role="alert">{error.message}</p> : null);

const Remember = ({ checked, onChange }) => (
  <label className="remember"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />Remember me</label>
);

// Google and GitHub sign-in are not offered yet. Change `ready` once one is switched on in Supabase.
const PROVIDERS = [
  { id: 'google', name: 'Google', Icon: Google, ready: false },
  { id: 'github', name: 'GitHub', Icon: GitHub, ready: false },
];

/** "or continue with" Google or GitHub. With `newTab` the current page, and what is typed on it, stays. */
function Social({ remember, newTab }) {
  const { oauth } = useStore();
  const { error, run } = useSubmit();
  const [soon, setSoon] = useState(null);
  const close = () => setSoon(null);
  return (
    <>
      <p className="or">or continue with</p>
      <div className="social">
        {PROVIDERS.map(({ id, name, Icon, ready }) => (
          <button key={id} type="button" className="btn" onClick={() => (ready ? run(() => oauth(id, remember, newTab)) : setSoon(name))}>
            <Icon />{name}{!ready && <em>Coming soon</em>}
          </button>
        ))}
      </div>
      <Problem error={error} />
      {soon && (
        <Modal title="Coming soon" small floating onClose={close} footer={<button type="button" className="btn primary" onClick={close}>Got it</button>}>
          <p>Signing in with {soon} isn't set up yet. For now, please use your email and password.</p>
        </Modal>
      )}
    </>
  );
}

/** Email and password. Used on the login page and when a session ends in the middle of work. */
export function LoginForm({ email, setEmail, remember, setRemember, onForgot }) {
  const { login, resend } = useStore();
  const [password, setPassword] = useState('');
  const [sentAgain, setSentAgain] = useState(false);
  const { busy, error, run, clear } = useSubmit();
  const first = useAutofocus();
  const retype = (set) => (next) => { clear(); set(next); };
  return (
    <form className="login" noValidate onSubmit={(e) => { e.preventDefault(); setSentAgain(false); run(() => login(email, password, remember)); }}>
      <EmailField inputRef={first} value={email} onChange={retype(setEmail)} error={aboutEmail(error) ? error : null} />
      <PasswordField value={password} onChange={retype(setPassword)} error={aboutEmail(error) ? null : error} />
      <div className="login-row">
        <Remember checked={remember} onChange={setRemember} />
        {onForgot && <button type="button" className="link" onClick={onForgot}>Forgot password?</button>}
      </div>
      {sentAgain && !error && <p className="hint" role="status">Sent. Open the newest email from us.</p>}
      {error?.unconfirmed && <p className="hint"><button type="button" className="link" onClick={() => run(async () => { await resend(email); setSentAgain(true); })}>Send the confirmation email again</button></p>}
      <button className="btn primary wide" disabled={busy}>{busy ? 'Logging in…' : 'Log In'}</button>
    </form>
  );
}

function SignupForm({ email, setEmail, remember, setRemember, onSent }) {
  const { signup } = useStore();
  const [password, setPassword] = useState('');
  const { busy, error, run, clear } = useSubmit();
  const first = useAutofocus();
  const retype = (set) => (next) => { clear(); set(next); };
  const submit = (e) => {
    e.preventDefault();
    run(async () => { if ((await signup(email, password, remember)).confirm) onSent('confirm'); });
  };
  return (
    <form className="login" noValidate onSubmit={submit}>
      <EmailField inputRef={first} value={email} onChange={retype(setEmail)} error={aboutEmail(error) ? error : null} />
      <PasswordField fresh value={password} onChange={retype(setPassword)} error={aboutEmail(error) ? null : error} hint="At least 8 characters" />
      <div className="login-row"><Remember checked={remember} onChange={setRemember} /></div>
      <button className="btn primary wide" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
    </form>
  );
}

function ForgotForm({ email, setEmail, onSent }) {
  const { forgot } = useStore();
  const { busy, error, run, clear } = useSubmit();
  const first = useAutofocus();
  return (
    <form className="login" noValidate onSubmit={(e) => { e.preventDefault(); run(async () => { await forgot(email); onSent('reset'); }); }}>
      <EmailField inputRef={first} value={email} onChange={(next) => { clear(); setEmail(next); }} error={error} />
      <button className="btn primary wide" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
    </form>
  );
}

/** Shown after the link in a password email: the person is signed in and picks a new password. */
function NewPasswordForm({ onDone }) {
  const { updatePassword } = useStore();
  const [password, setPassword] = useState('');
  const { busy, error, run, clear } = useSubmit();
  const first = useAutofocus();
  return (
    <form className="login" noValidate onSubmit={(e) => { e.preventDefault(); run(async () => { await updatePassword(password); onDone(); }); }}>
      <PasswordField inputRef={first} label="New password" fresh value={password} onChange={(next) => { clear(); setPassword(next); }} error={error} hint="At least 8 characters" />
      <button className="btn primary wide" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
    </form>
  );
}

const TITLES = {
  login: ['Welcome back', 'Log in to your devnote account'],
  signup: ['Create your account', 'Your own private devnote workspace'],
  forgot: ['Reset your password', 'We will email you a link to set a new one'],
  reset: ['Set a new password', 'Then you are straight back in'],
};

const SENT = {
  confirm: 'Open the link we sent to confirm your account.',
  reset: 'If that address has an account, a link to set a new password is on its way.',
};

export function SessionEnded({ onClose }) {
  const [email, setEmail] = useState(useStore().user?.email ?? '');
  const [remember, setRemember] = useState(true);
  return (
    <Modal title="Log in again" small onClose={onClose}>
      <p className="muted">Your session ended. Log in to carry on. What you typed is still here.</p>
      <LoginForm email={email} setEmail={setEmail} remember={remember} setRemember={setRemember} />
      <Social remember={remember} newTab />
    </Modal>
  );
}

/** `start` is the view to open with; `notice` explains how a sign-in link turned out. */
export default function LoginPage({ start = 'login', notice, onDone }) {
  const [view, setView] = useState(start);
  const [sent, setSent] = useState(null);
  const [email, setEmail] = useState('');
  const [remember, setRemember] = useState(false);
  const [title, subtitle] = TITLES[view] ?? ['Check your email', null];
  const go = (next) => { setSent(null); setView(next); };
  const onSent = (kind) => { setSent(kind); setView('sent'); };
  const form = { email, setEmail, remember, setRemember };

  // This page is always light, whatever theme the workspace uses.
  useEffect(() => {
    document.documentElement.dataset.theme = 'light';
    document.querySelector('meta[name="theme-color"]').content = '#fcf6ff';
  }, []);

  return (
    <div className="auth">
      <Waves />
      <main className="auth-card">
        <Logo />
        <h1>{title}</h1>
        {subtitle && <p className="auth-sub">{subtitle}</p>}
        {notice && view === 'login' && <p className="notice" role="status">{notice}</p>}

        {view === 'login' && <LoginForm {...form} onForgot={() => go('forgot')} />}
        {view === 'signup' && <SignupForm {...form} onSent={onSent} />}
        {view === 'forgot' && <ForgotForm {...form} onSent={onSent} />}
        {view === 'reset' && <NewPasswordForm onDone={onDone} />}
        {view === 'sent' && (
          <>
            <p className="auth-sub">{SENT[sent]} It went to <strong>{email}</strong>. Open it in this same browser.</p>
            <button type="button" className="btn primary wide" onClick={() => go('login')}>Back to log in</button>
          </>
        )}

        {(view === 'login' || view === 'signup') && <Social remember={remember} />}
        {view === 'login' && <p className="auth-foot">Don't have an account? <button type="button" className="link" onClick={() => go('signup')}>Sign up</button></p>}
        {view === 'signup' && <p className="auth-foot">Already have an account? <button type="button" className="link" onClick={() => go('login')}>Log in</button></p>}
        {view === 'forgot' && <p className="auth-foot"><button type="button" className="link" onClick={() => go('login')}>Back to log in</button></p>}
      </main>
    </div>
  );
}
