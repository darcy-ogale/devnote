// Accounts are Supabase Auth accounts. The browser logs in and keeps the login in its own storage; every
// read and write then happens as that person, and Row Level Security in the database keeps accounts apart.
import { HttpError, explain } from './store.js';

const PROVIDERS = { google: 'Google', github: 'GitHub' };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 8;
export const SESSION = 'devnote.session';
const FORGET = 'devnote.forget'; // set when "Remember me" was off

/**
 * Where the login is kept. With "Remember me" off it goes in sessionStorage, which the browser empties
 * when the tab closes. The one-time code behind an emailed link always goes in localStorage, because
 * the link opens in a new tab.
 */
export function createStorage(local, tab) {
  return {
    getItem: (name) => tab.getItem(name) ?? local.getItem(name),
    setItem(name, value) {
      const temporary = name === SESSION && local.getItem(FORGET) === '1';
      (temporary ? local : tab).removeItem(name);
      (temporary ? tab : local).setItem(name, value);
    },
    removeItem(name) { tab.removeItem(name); local.removeItem(name); },
    remember(on) { if (on) local.removeItem(FORGET); else local.setItem(FORGET, '1'); },
  };
}

/** What to tell a person about an error from Supabase Auth: [status, message]. */
const MESSAGES = {
  invalid_credentials: [401, 'Wrong email or password.'],
  email_not_confirmed: [403, 'Confirm your email first. Open the link we sent you.'],
  user_already_exists: [409, 'An account with this email already exists. Log in instead.'],
  email_exists: [409, 'An account with this email already exists. Log in instead.'],
  signup_disabled: [403, 'New sign-ups are turned off for this DEVNOTE.'],
  same_password: [400, 'That is your current password. Choose a different one.'],
  over_email_send_rate_limit: [429, 'Too many emails were sent just now. Wait a while and try again.'],
  over_request_rate_limit: [429, 'Too many tries just now. Wait a few minutes and try again.'],
  email_address_not_authorized: [400, 'Supabase only emails members of your project until you add your own email service (Authentication → Emails).'],
};

function explainAuth(error) {
  if (MESSAGES[error.code]) return new HttpError(...MESSAGES[error.code]);
  if (error.message === 'Invalid API key') return explain({ error, status: 401 });
  if (!error.status || error.status >= 500) return explain({ error, status: 0 });
  return new HttpError(error.status, error.message);
}

const check = ({ data, error }) => {
  if (error) throw explainAuth(error);
  return data;
};

function emailFrom(body) {
  const email = String(body.email ?? '').trim();
  if (!EMAIL.test(email)) throw new HttpError(400, 'Enter a valid email address.');
  return email;
}

function newPasswordFrom(body) {
  const password = String(body.password ?? '');
  if (password.length < MIN_PASSWORD) throw new HttpError(400, `Use at least ${MIN_PASSWORD} characters.`);
  return password;
}

/**
 * Logging in and out. `appUrl` is where emailed links and Google/GitHub come back to; Supabase only
 * follows it if the project lists it under Authentication → URL Configuration.
 */
export function createAuth({ client, url, key, fetch, storage, appUrl, failDelay }) {
  /** Who is logged in. Throws 401 when nobody is. */
  async function user() {
    const { data, error } = await client.auth.getSession();
    if (error && (error.name === 'AuthRetryableFetchError' || error.status >= 500)) throw explainAuth(error);
    if (!data.session) throw new HttpError(401, 'Log in to continue.');
    return { id: data.session.user.id, email: data.session.user.email };
  }

  const forms = {
    async login(body) {
      const email = emailFrom(body);
      const password = String(body.password ?? '');
      if (!password) throw new HttpError(400, 'Enter your password.');
      storage.remember(Boolean(body.remember));
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (!error) return { ok: true };
      if (error.code === 'email_not_confirmed') {
        throw Object.assign(new HttpError(...MESSAGES[error.code]), { unconfirmed: true });
      }
      if (error.code === 'invalid_credentials') await new Promise((resolve) => setTimeout(resolve, failDelay)); // slows down guessing
      throw explainAuth(error);
    },

    async signup(body) {
      const email = emailFrom(body);
      const password = newPasswordFrom(body);
      storage.remember(Boolean(body.remember));
      const data = check(await client.auth.signUp({ email, password, options: { emailRedirectTo: appUrl } }));
      return data.session ? { ok: true } : { ok: true, confirm: true };
    },

    async resend(body) {
      check(await client.auth.resend({ type: 'signup', email: emailFrom(body), options: { emailRedirectTo: appUrl } }));
      return { ok: true };
    },

    // The answer is the same whether or not the address has an account.
    async forgot(body) {
      check(await client.auth.resetPasswordForEmail(emailFrom(body), { redirectTo: appUrl }));
      return { ok: true };
    },

    async oauth(body) {
      const provider = String(body.provider ?? '');
      if (!Object.hasOwn(PROVIDERS, provider)) throw new HttpError(400, 'Choose Google or GitHub.');
      // Asked first, because Supabase answers a provider that is off with a bare error page.
      const settings = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
        .then((r) => r.json()).catch(() => null);
      if (!settings?.external) throw explain({ error: { message: settings?.message ?? 'fetch failed' }, status: 0 });
      if (!settings.external[provider]) {
        throw new HttpError(400, `${PROVIDERS[provider]} sign-in isn't turned on yet. Turn it on in Supabase under Authentication → Sign In / Providers.`);
      }
      storage.remember(Boolean(body.remember));
      const data = check(await client.auth.signInWithOAuth({ provider, options: { redirectTo: appUrl, skipBrowserRedirect: true } }));
      return { url: data.url };
    },

    async password(body) {
      await user();
      check(await client.auth.updateUser({ password: newPasswordFrom(body) }));
      return { ok: true };
    },

    async logout() {
      // The login is removed from this device first, so this works without a connection too.
      await client.auth.signOut({ scope: 'local' }).catch(() => {});
      return { ok: true };
    },
  };

  /**
   * Google, GitHub and the emailed links come back to the app with a one-time code in the address.
   * Returns the query string the address should have instead, or null if there is nothing to do.
   */
  async function finishReturn(search) {
    const query = new URLSearchParams(search);
    const notice = (message) => `?${new URLSearchParams({ auth: 'error', message })}`;
    const refused = query.get('error_description') || query.get('error');
    if (refused) return notice(refused);
    const code = query.get('code');
    if (code === null) return null;
    if (!code) return '?auth=link';
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error?.name === 'AuthRetryableFetchError') return notice(explainAuth(error).message);
    // The other half of the code is stored in the browser that asked for the link.
    if (error) return '?auth=link';
    return data.redirectType === 'recovery' ? '?auth=reset' : '';
  }

  return { user, forms, finishReturn };
}
