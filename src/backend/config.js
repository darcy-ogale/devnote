import { PROJECT } from '../project.js';

/** The project to use: your own if you set either value, otherwise the one built into the app. */
export function settingsFrom(env) {
  const own = {
    SUPABASE_URL: env.VITE_SUPABASE_URL?.trim() ?? '',
    SUPABASE_PUBLISHABLE_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '',
  };
  return own.SUPABASE_URL || own.SUPABASE_PUBLISHABLE_KEY ? own : PROJECT;
}

const WHERE = 'in src/project.js (or in a .env file, with VITE_ in front of each name)';

const jwtRole = (key) => {
  try { return JSON.parse(atob(key.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).role; } catch { return null; }
};
const address = (url) => {
  try { return new URL(url); } catch { return null; }
};

/** Says what is wrong with the Supabase settings, or null if they look right. */
export function configProblem(settings) {
  const url = settings.SUPABASE_URL?.trim();
  const key = settings.SUPABASE_PUBLISHABLE_KEY?.trim();
  const missing = [!url && 'SUPABASE_URL', !key && 'SUPABASE_PUBLISHABLE_KEY'].filter(Boolean);
  if (missing.length) return `Set ${missing.join(' and ')} ${WHERE}.`;

  const parsed = address(url);
  if (!parsed?.protocol.startsWith('http') || parsed.hostname === 'supabase.com' || /your-project/i.test(url)) {
    return `SUPABASE_URL should be your Project URL, which looks like https://abcd.supabase.co. Change it ${WHERE}.`;
  }
  // The secret key skips Row Level Security, which is what keeps accounts apart.
  if (key.startsWith('sb_secret_') || jwtRole(key) === 'service_role') {
    return `SUPABASE_PUBLISHABLE_KEY holds the secret key, so anyone could see everyone's data. Put the publishable key ${WHERE}.`;
  }
  if (key.includes('...')) return `SUPABASE_PUBLISHABLE_KEY still has the example value. Put your publishable key ${WHERE}.`;
  return null;
}
