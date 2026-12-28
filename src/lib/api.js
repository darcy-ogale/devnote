import { createBackend } from '../backend/index.js';
import { configProblem, settingsFrom } from '../backend/config.js';

const settings = settingsFrom(import.meta.env);
const problem = configProblem(settings);
const backend = problem ? null : createBackend({
  url: settings.SUPABASE_URL.trim(),
  key: settings.SUPABASE_PUBLISHABLE_KEY.trim(),
  local: window.localStorage,
  session: window.sessionStorage,
  appUrl: window.location.origin + window.location.pathname,
});

export async function request(method, url, body, options) {
  if (!backend) throw Object.assign(new Error(problem), { status: 503 });
  return backend.request(method, url, body, options);
}

/** Finishes a visit that came back from an emailed link, Google or GitHub. */
export const finishReturn = (search) => (backend ? backend.finishReturn(search) : Promise.resolve(null));
