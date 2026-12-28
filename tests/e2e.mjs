// Browser check of logging in and of every page at several sizes. Needs Playwright.
// It ADDS AND DELETES records, so it only runs against a throwaway Supabase project, with an account made for it.
// Put that project's VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in the environment, then:
//   npm run build && node tests/serve-like-pages.mjs
//   E2E_THROWAWAY=1 E2E_EMAIL=... E2E_PASSWORD=... URL=http://localhost:5173/devnote/ node tests/e2e.mjs
// With E2E_MAILPIT (a local mail catcher) it also creates an account and resets its password through the emails.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { PROJECT } from '../src/project.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const URL = (process.env.URL || 'http://localhost:5173/').replace(/\/?$/, '/');
const {
  OUT, E2E_EMAIL: EMAIL, E2E_PASSWORD: PASSWORD, E2E_MAILPIT: MAILPIT,
  VITE_SUPABASE_URL: SUPABASE, VITE_SUPABASE_PUBLISHABLE_KEY: KEY,
} = process.env;
if (!process.env.E2E_THROWAWAY || !EMAIL || !PASSWORD || !SUPABASE || !KEY || SUPABASE === PROJECT.SUPABASE_URL) {
  console.error('This adds and deletes records. Set E2E_THROWAWAY=1, E2E_EMAIL, E2E_PASSWORD, and the VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY of a throwaway project.');
  process.exit(1);
}

/** What the database holds for an account, asked directly and not through the app. */
async function stored(email = EMAIL, password = PASSWORD) {
  const client = createClient(SUPABASE, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  assert.equal((await client.auth.signInWithPassword({ email, password })).error, null);
  const { data, error } = await client.rpc('devnote_snapshot');
  assert.equal(error, null);
  return data;
}

/** The newest link mailed to `address`. */
async function mailedLink(address, seen) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)).json();
    const message = list.messages.find((m) => !seen.has(m.ID));
    if (message) {
      seen.add(message.ID);
      const { HTML } = await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json();
      return HTML.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/)[1].replaceAll('&amp;', '&');
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No email arrived for ${address}`);
}
const PAGES = ['dashboard', 'tasks', 'priorities', 'bugs', 'updates', 'ideas', 'notes', 'settings', 'data'];
const browser = await chromium.launch();
const errors = [];

for (const width of (process.env.WIDTHS || '320,390,768,1024,1280,1600').split(',').map(Number)) {
  const touch = width < 1024;
  const context = await browser.newContext({ viewport: { width, height: touch ? 800 : 900 }, hasTouch: touch, isMobile: width < 768 });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${width}: ${e.message}`));
  // These refusals are provoked on purpose below; every step still checks that it succeeded.
  const provoked = (m) => /net::ERR_FAILED/.test(m.text())
    || (/status of (400|404)/.test(m.text()) && /\/auth\/v1\/token/.test(m.location().url));
  page.on('console', (m) => m.type() === 'error' && !provoked(m) && errors.push(`${width}: ${m.text()} ${m.location().url}`));
  const noOverflow = async (where) => {
    const extra = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth;
      const scope = [...document.querySelectorAll('dialog[open]')].at(-1) || document.querySelector('.app') || document.body;
      return [...scope.querySelectorAll('button, input, select, textarea, a, h1, h2, h3, .badge')]
        .filter((el) => !el.closest('.sidebar, pre') && el.getClientRects().length && el.getBoundingClientRect().right > limit + 1)
        .map((el) => el.outerHTML.slice(0, 90))
        .concat(document.documentElement.scrollWidth > limit ? ['page scrolls sideways'] : []);
    });
    assert.deepEqual(extra, [], `overflow at ${width} on ${where}`);
  };
  const toast = (text) => page.locator('.toast', { hasText: text }).last().waitFor();
  const id = `w${width}`;

  const email = page.getByLabel('Email address');
  const password = page.getByLabel('Password', { exact: true });
  const logInButton = page.getByRole('button', { name: 'Log In', exact: true });
  const heading = (name) => page.getByRole('heading', { name }).waitFor();
  const logIn = async (address = EMAIL, secret = PASSWORD) => {
    await email.fill(address);
    await password.fill(secret);
    await logInButton.click();
    await password.waitFor({ state: 'detached' });
  };
  /** Whether the login is in [localStorage, sessionStorage]. */
  const keptIn = () => page.evaluate(() => [localStorage, sessionStorage].map((s) => s.getItem('devnote.session') !== null));
  const logOut = async () => {
    await page.goto(`${URL}#/settings`);
    await page.getByRole('button', { name: 'Log out' }).click();
    await heading('Welcome back');
    assert.deepEqual(await keptIn(), [false, false], 'logged out');
  };

  // The loading screen is part of the page itself: it is up before any of the app's code has arrived, with
  // the devnote logo. It does not mention a workspace, because nobody has logged in yet
  const splash = page.locator('#splash');
  const workspaceText = splash.getByText('Loading your workspace');
  const logo = splash.getByRole('img', { name: 'devnote' });
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.goto(URL);
  await logo.waitFor();
  assert.equal(await workspaceText.isVisible(), false, 'no workspace text while the app is only opening');
  assert.equal(await splash.locator('img[src*="mark"]').count(), 1, 'it shows the logo mark');
  assert.equal(await splash.locator('img[src*="icon"]').count(), 0, 'and not the app icon');
  await noOverflow('loading');
  if (OUT) await page.screenshot({ path: `${OUT}/loading-${width}.png` });
  await page.unroute('**/assets/*.js');

  await page.goto(URL);
  await heading('Welcome back');
  await splash.waitFor({ state: 'hidden' });
  await page.getByRole('img', { name: 'devnote' }).first().waitFor();
  await noOverflow('log in');
  const button = await logInButton.boundingBox();
  assert.ok(button.y + button.height <= page.viewportSize().height, `log in button is on the first screen at ${width}`);
  if (OUT) await page.screenshot({ path: `${OUT}/login-${width}.png` });

  await email.fill(EMAIL);
  await password.fill('not the password');
  // The password can be shown to check for typos
  await page.getByRole('button', { name: 'Show password' }).click();
  assert.equal(await password.getAttribute('type'), 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  assert.equal(await password.getAttribute('type'), 'password');
  // ...and Caps Lock is pointed out
  await password.dispatchEvent('keydown', { key: 'A', modifierCapsLock: true });
  await page.getByText('Caps Lock is on').waitFor();
  await password.dispatchEvent('keyup', { key: 'a' });
  await page.getByText('Caps Lock is on').waitFor({ state: 'detached' });
  await logInButton.click();
  // A wrong password is answered by a small popup at the password box, not by a line of red text
  const tip = page.locator('.field', { has: password }).getByRole('alert');
  await tip.getByText('Wrong email or password.').waitFor();
  assert.equal(await page.locator('.auth-card .error').count(), 0, 'no red line of text');
  await page.waitForTimeout(350); // the box shakes first
  const [box, bubble, emailBox] = [await password.locator('..').boundingBox(), await tip.boundingBox(), await email.locator('..').boundingBox()];
  const labelEnd = await password.evaluate((input) => { const text = document.createRange(); text.selectNodeContents(input.labels[0]); return text.getBoundingClientRect().right; });
  const gap = box.y - (bubble.y + bubble.height);
  assert.ok(gap >= 0 && gap <= 12, `the popup sits right above the password box at ${width}, gap ${gap}`);
  assert.ok(bubble.y >= emailBox.y + emailBox.height && bubble.x >= labelEnd, `and covers neither the label nor the box above at ${width}`);
  await noOverflow('wrong password');
  if (OUT) await page.screenshot({ path: `${OUT}/wrong-${width}.png` });
  // ...and it goes as soon as the password is typed again
  await password.fill('another try');
  await tip.waitFor({ state: 'detached' });
  await logInButton.click();
  await tip.waitFor();

  // Google and GitHub are not offered yet: each button says so, and a popup explains
  for (const name of ['Google', 'GitHub']) {
    const button = page.getByRole('button', { name });
    await button.getByText('Coming soon').waitFor();
    await button.click();
    const popup = page.locator('dialog');
    await popup.getByRole('heading', { name: 'Coming soon' }).waitFor();
    await popup.getByText(`Signing in with ${name} isn't set up yet`).waitFor();
    await noOverflow(`${name} popup`);
    if (OUT && name === 'Google') { await page.waitForTimeout(350); await page.screenshot({ path: `${OUT}/soon-${width}.png` }); }
    await popup.getByRole('button', { name: 'Got it' }).click();
    await popup.waitFor({ state: 'detached' });
  }

  assert.equal(await page.getByRole('button', { name: 'Help' }).count(), 0, 'there is no Help link');

  await page.getByRole('button', { name: 'Sign up' }).click();
  await heading('Create your account');
  await email.fill(`someone-${id}@example.com`);
  await password.fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByText('Use at least 8 characters').waitFor();
  await noOverflow('sign up');
  await page.getByRole('button', { name: 'Log in' }).click();

  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await heading('Reset your password');
  await email.fill(`nobody-${id}@example.com`);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await heading('Check your email');
  await noOverflow('check email');
  await page.getByRole('button', { name: 'Back to log in' }).click();

  // Right after logging in, and only then, the loading screen says the workspace is on its way
  let arrive;
  const slow = new Promise((resolve) => { arrive = resolve; });
  await page.route('**/rpc/devnote_snapshot', async (route) => { await slow; await route.continue(); });
  // Without "Remember me" the session ends with the browser; with it, it is kept
  await logIn();
  await workspaceText.waitFor();
  assert.equal(await page.getByText('Loading your workspace').count(), 1, 'there is only one loading screen');
  arrive();
  await splash.waitFor({ state: 'hidden' });
  await page.unroute('**/rpc/devnote_snapshot');
  assert.deepEqual(await keptIn(), [false, true]);
  await logOut();
  await page.goto(URL);
  await page.getByLabel('Remember me').check();
  await logIn();
  assert.deepEqual(await keptIn(), [true, false]);
  // Opening the app again while still logged in is plain loading again
  await page.locator('.hero').waitFor();
  let open;
  const stillSlow = new Promise((resolve) => { open = resolve; });
  await page.route('**/rpc/devnote_snapshot', async (route) => { await stillSlow; await route.continue(); });
  await page.reload();
  await logo.waitFor();
  await page.waitForTimeout(400);
  assert.equal(await workspaceText.isVisible(), false, 'no workspace text when opening the app');
  open();
  await splash.waitFor({ state: 'hidden' });
  await page.unroute('**/rpc/devnote_snapshot');
  await page.goto(`${URL}#/dashboard`);
  // The dashboard lists tasks once
  await page.getByLabel('New task title').waitFor();
  assert.deepEqual(await page.locator('.columns h2').allTextContents(), ['Upcoming priorities', 'Calendar']);
  const [first, last] = [await page.locator('.columns .card').first().boundingBox(), await page.locator('.columns .card').last().boundingBox()];
  assert.equal(Math.round(first.width), Math.round(last.width), `no empty half beside the priorities at ${width}`);
  // On a computer the sidebar always stays open, even if an earlier version remembered it as closed
  if (width >= 1024) {
    await page.evaluate(() => localStorage.setItem('devnote.sidebar', 'collapsed'));
    await page.reload();
    await page.getByLabel('New task title').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Toggle sidebar' }).count(), 0, 'no button closes the sidebar');
    assert.ok((await page.locator('.sidebar').boundingBox()).width >= 200, `sidebar is open at ${width}`);
  }
  // Quick add, then create through the form
  await page.getByLabel('New task title').fill(`Quick ${id}`);
  await page.getByLabel('New task title').press('Enter');
  await toast('Task added');
  await page.getByRole('button', { name: 'Quick add task' }).click();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByText('Task title is required').waitFor();
  await page.locator('#f-title').fill(`Form ${id} with-a-very-long-unbroken-name-to-test-wrapping-abcdefghijklmnopqrstuvwxyz`);
  await page.locator('#f-priority').selectOption('Urgent');
  await page.locator('#f-tags').fill('ui, api');
  await noOverflow('task form');
  if (OUT && width === 390) await page.screenshot({ path: `${OUT}/form-390.png` });
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });

  // An ended session asks to log in again without throwing away what was typed
  await page.getByRole('button', { name: 'Quick add task' }).click();
  await page.locator('#f-title').fill(`Kept ${id}`);
  await page.evaluate(() => localStorage.removeItem('devnote.session')); // as if the session had ended
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await password.waitFor();
  await noOverflow('session ended');
  // A popup opened from there closes by itself, leaving the log-in box where it was
  await page.getByRole('button', { name: 'Google' }).click();
  await page.getByRole('heading', { name: 'Coming soon' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('heading', { name: 'Coming soon' }).waitFor({ state: 'detached' });
  await page.waitForTimeout(200);
  assert.equal(await page.getByRole('heading', { name: 'Log in again' }).count(), 1, 'only the popup closed');
  if (OUT && [390, 1280].includes(width)) { await page.waitForTimeout(350); await page.screenshot({ path: `${OUT}/expired-${width}.png` }); }
  await logIn();
  assert.equal(await page.locator('#f-title').inputValue(), `Kept ${id}`, 'the form survives logging in again');
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });

  await page.goto(`${URL}#/tasks`);
  // A change shows at once, even while the server is still answering
  const quickStatus = page.getByLabel(`Status of Quick ${id}`);
  let answer;
  const held = new Promise((resolve) => { answer = resolve; });
  await page.route('**/rest/v1/rpc/devnote_apply', async (route) => { await held; await route.continue(); });
  await quickStatus.selectOption('On Hold');
  assert.equal(await quickStatus.inputValue(), 'On Hold', 'status shows before the server answers');
  answer();
  await toast('Marked On Hold');
  await page.unroute('**/rest/v1/rpc/devnote_apply');
  // ...and goes back if it cannot be saved
  await page.route('**/rest/v1/rpc/devnote_apply', (route) => route.abort());
  await quickStatus.selectOption('Not Started');
  await toast('Cannot reach Supabase.');
  assert.equal(await quickStatus.inputValue(), 'On Hold', 'a change that was not saved is undone');
  await page.unroute('**/rest/v1/rpc/devnote_apply');

  await page.getByLabel(`Status of Quick ${id}`).selectOption('In Progress');
  await toast('Marked In Progress');
  await page.getByLabel(`Completed: Quick ${id}`).click();
  await toast('Task completed');
  await page.getByPlaceholder('Search tasks').fill(`Quick ${id}`);
  assert.equal(await page.locator('.list .row').count(), 1);
  await page.locator('.row-main').click();
  await noOverflow('task view');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.locator('#f-title').fill(`Renamed ${id}`);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  await page.getByPlaceholder('Search tasks').fill(`Renamed ${id}`);
  await page.locator('.row-main').click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.locator('dialog.small .btn.danger').click();
  await toast('Deleted');

  for (const [route, button, extra] of [['bugs', 'Report bug', 'Add bug'], ['updates', 'New update', 'Add update'], ['ideas', 'New idea', 'Add idea']]) {
    await page.goto(`${URL}#/${route}`);
    await page.getByRole('button', { name: button }).click();
    if (route === 'updates') await page.locator('#f-version').fill('v1.0.0');
    await page.locator('#f-title').fill(`${route} ${id}`);
    await noOverflow(`${route} form`);
    await page.getByRole('button', { name: extra }).click();
    await page.getByText(`${route} ${id}`).first().waitFor();
  }
  await page.getByRole('button', { name: 'Convert to task' }).first().click();
  await toast('Task created from idea');

  await page.goto(`${URL}#/notes`);
  await page.getByRole('button', { name: 'New note' }).click();
  await page.getByLabel('Note title').fill(`Note ${id}`);
  await page.getByLabel('Note content').fill('## Heading\n\n- [ ] check me\n\n```js\nconst reallyLongVariableName = "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz";\n```\n');
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Preview' }).click();
  await page.locator('.markdown input[type=checkbox]').click();
  await page.getByText('Saved', { exact: true }).waitFor();
  await noOverflow('note editor');
  if (OUT && [390, 1280].includes(width)) await page.screenshot({ path: `${OUT}/note-${width}.png` });
  await page.reload();
  await page.getByRole('button', { name: 'Preview' }).click();
  assert.equal(await page.locator('.markdown input').isChecked(), true, 'checklist persisted');
  assert.ok(await page.locator('.hljs-keyword').count(), 'syntax highlighting');
  // Typing and leaving straight away must not lose text
  await page.getByRole('button', { name: 'Write' }).click();
  await page.getByLabel('Note content').fill('left quickly');
  const noteUrl = page.url();
  await page.goto(`${URL}#/dashboard`);
  await page.waitForTimeout(400);
  await page.goto(noteUrl);
  await page.getByRole('button', { name: 'Preview' }).click();
  await page.locator('.markdown').getByText('left quickly').waitFor();
  // ...and so must closing the page straight after typing, before the autosave timer runs
  await page.getByRole('button', { name: 'Write' }).click();
  await page.getByLabel('Note content').fill('typed as the page closed');
  await page.goto('about:blank');
  let saved;
  for (let attempt = 0; attempt < 20 && saved !== 'typed as the page closed'; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    saved = (await stored()).notes.find((n) => n.title === `Note ${id}`)?.content;
  }
  assert.equal(saved, 'typed as the page closed', 'text typed just before closing reached the database');
  await page.goto(noteUrl);

  await page.getByRole('button', { name: 'Search everything' }).click();
  await page.getByPlaceholder('Search tasks, bugs, notes…').fill(id);
  assert.ok(await page.locator('.results li').count() >= 4);
  await page.locator('dialog .filter-row .btn').click();
  await noOverflow('search');
  await page.locator('dialog').getByRole('button', { name: 'Close' }).click();

  // Export downloads a file, and that file can be imported again
  await page.goto(`${URL}#/data`);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export to JSON' }).click();
  const file = await (await download).path();
  const exported = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual([exported.app, exported.data.notes.some((n) => n.title === `Note ${id}`)], ['devnote', true]);
  await page.locator('input[type=file]').setInputFiles({ name: 'devnote.json', mimeType: 'application/json', buffer: readFileSync(file) });
  await toast('Data imported');
  await page.goto(`${URL}#/dashboard`);

  // A calendar of Philippine holidays, which also shows what is due
  await page.getByRole('button', { name: 'Quick add task' }).click();
  await page.locator('#f-title').fill(`Cal ${id}`);
  await page.locator('#f-dueDate').fill('2027-12-24');
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  const calendar = page.locator('.calendar');
  const shownMonth = calendar.locator('.cal-month strong');
  assert.equal(await shownMonth.textContent(), new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), 'opens on this month');
  await noOverflow('calendar, this month');
  if (OUT) await calendar.screenshot({ path: `${OUT}/calendar-now-${width}.png` });
  for (let clicks = 0; clicks < 30 && await shownMonth.textContent() !== 'December 2027'; clicks++) {
    await calendar.getByRole('button', { name: 'Next month' }).click();
  }
  assert.deepEqual(await calendar.locator('.cal-list .name').allTextContents(),
    ['Feast of the Immaculate Conception', 'Christmas Eve', 'Christmas Day', 'Rizal Day', 'Last Day of the Year']);
  // (other widths in the same run leave their own task on this day)
  const eve = calendar.getByRole('button', { name: /^Friday, December 24, 2027, Christmas Eve, \d+ tasks? due$/ });
  const cell = await eve.boundingBox();
  assert.ok(cell.width >= 32 && cell.height >= 44, `a day is big enough to tap at ${width}: ${cell.width}x${cell.height}`);
  await eve.click();
  await calendar.getByText('Special non-working day').first().waitFor();
  assert.equal(await calendar.locator('.cal-list h3').textContent(), 'Friday, December 24');
  if (OUT) await calendar.screenshot({ path: `${OUT}/calendar-day-${width}.png` });
  await calendar.getByRole('button', { name: `Cal ${id}` }).click();
  await page.getByRole('heading', { name: `Cal ${id}` }).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  await calendar.getByRole('button', { name: 'Whole month' }).click();
  assert.equal(await calendar.locator('.cal-list li').count(), 5);
  await noOverflow('calendar');
  if (OUT) await calendar.screenshot({ path: `${OUT}/calendar-${width}.png` });
  await calendar.getByRole('button', { name: 'Today' }).click();
  assert.equal(await calendar.locator('.cal-day[aria-current=date]').count(), 1);

  if (width < 768) {
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('link', { name: 'Data Management' }).click();
    await page.getByRole('heading', { name: 'Data management' }).waitFor();
  }
  for (const route of PAGES) {
    await page.goto(`${URL}#/${route}`);
    await page.waitForTimeout(300);
    await noOverflow(route);
    if (OUT && [320, 390, 768, 1280].includes(width) && ['dashboard', 'tasks', 'bugs'].includes(route)) await page.screenshot({ path: `${OUT}/${route}-${width}.png` });
  }
  await logOut();

  // A link that cannot be completed here explains itself (this is where a wrong redirect setting lands too)
  await page.goto(`${URL}?code=not-a-real-code`);
  await page.getByText('Open the link in the same browser').waitFor();
  await noOverflow('link message');

  if (MAILPIT && [390, 1280].includes(width)) {
    // A brand-new account: confirmed by email, and starting with an empty workspace of its own
    const [address, seen] = [`new-${id}-${Date.now()}@example.com`, new Set()];
    await page.goto(URL);
    await page.getByRole('button', { name: 'Sign up' }).click();
    await email.fill(address);
    await password.fill('first password 1');
    await page.getByRole('button', { name: 'Create account' }).click();
    await heading('Check your email');
    // Logging in before confirming is answered at the email box, with a way to get the email again
    await page.getByRole('button', { name: 'Back to log in' }).click();
    await password.fill('first password 1');
    await logInButton.click();
    await page.locator('.field', { has: email }).getByRole('alert').getByText('Confirm your email first').waitFor();
    await noOverflow('unconfirmed');
    await page.waitForTimeout(1100); // Supabase sends one email a second to an address
    await page.getByRole('button', { name: 'Send the confirmation email again' }).click();
    await page.getByText('Sent. Open the newest email from us.').waitFor();
    await page.goto(await mailedLink(address, seen));
    await page.locator('.hero').waitFor();
    assert.equal(new globalThis.URL(page.url()).search, '', 'the one-time code is gone from the address');
    await page.goto(`${URL}#/settings`);
    await page.getByText(`Logged in as ${address}`).waitFor();
    const mine = await stored(address, 'first password 1');
    assert.deepEqual([mine.tasks.length, mine.notes.length], [0, 0]);
    await logOut();

    // Forgotten password: the emailed link leads to the "new password" screen
    await page.goto(URL);
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await email.fill(address);
    await page.waitForTimeout(1100); // Supabase sends one email a second to an address
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await heading('Check your email');
    await page.goto(await mailedLink(address, seen));
    await heading('Set a new password');
    await noOverflow('new password');
    if (OUT) await page.screenshot({ path: `${OUT}/reset-${width}.png` });
    await page.getByLabel('New password', { exact: true }).fill('second password 2');
    await page.getByRole('button', { name: 'Save password' }).click();
    await page.locator('.hero').waitFor();
    await logOut();
    await page.goto(URL);
    await logIn(address, 'second password 2');
    await logOut();
  }

  console.log(`${width}px ok`);
  await context.close();
}
await browser.close();
assert.deepEqual(errors, [], errors.join('\n'));
console.log('no browser errors');
