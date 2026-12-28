# devnote

Your developer workspace: tasks, bugs, changelog, ideas and Markdown notes. Your data lives in your own
Supabase project, Vercel serves the app, and you can install it on your phone like any other app.

There is no server to run: the app talks straight to Supabase from the browser. What keeps your data private
is your login and the rules in `supabase/schema.sql`.

## 1. Put it online with Vercel

Connect your repository to a Vercel project (**Settings → Git**). Vercel then builds and publishes every push to
`main`. The settings are in `vercel.json`.

## 2. Tell Supabase your address

In your project on [supabase.com](https://supabase.com/dashboard), under **Authentication → URL Configuration**:

| Setting | Value |
|---|---|
| Site URL | `https://devnote-black.vercel.app/` |
| Redirect URLs | `https://devnote-black.vercel.app/**` and `http://localhost:5173/**` |

Emailed links need this. Logging in with email and password works without it.

## 3. Make your account, then close the door

In Supabase open **Authentication → Users → Add user → Create new user**, tick **Auto Confirm User**, and log in
to devnote with that email and password.

Then, under **Authentication → Sign In / Providers**, turn off **Allow new users to sign up**. Your site is public,
so otherwise anyone who finds it can create an account in your project. (They would only see their own data.)

**Sign up** and **Forgot password?** inside the app send email, and Supabase's built-in email only reaches members
of your Supabase organisation, a few messages an hour. For more, add your own email service under
**Authentication → Emails → SMTP Settings**. Open an emailed link in the same browser you asked for it from.

## Install it on your phone

1. Open your `vercel.app` address in Chrome.
2. Open the **⋮** menu and choose **Install and create shortcut** (some versions say **Add to Home screen**),
   then **Install**.

It opens in its own window with the devnote icon. It needs an internet connection; without one it shows an
offline screen. On a computer, use the install icon at the right of Chrome's address bar. On iPhone, use
Safari's **Share → Add to Home Screen**.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22, 24 or 26. In this folder:

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173. Stop it with Ctrl+C. It uses the same database as the online version.

To try it on a phone on the same Wi-Fi, use `npm run dev:phone` and open the `Network:` address it prints.
That connection is not encrypted, so only do this on a network you trust.

## Calendar and holidays

The dashboard calendar shows the nationwide holidays of the Philippines (not city or provincial ones) and your open
tasks on the day they are due. The days off for 2026 (Proclamation 1006) and 2027 (Proclamation 1427) are written
into `src/lib/holidays.js`, with the special working days set by law. Eid'l Fitr and Eid'l Adha are estimates until
Malacañang announces them, and each new year's list has to be added to that file when it comes out.

## Google and GitHub buttons

They are marked **Coming soon**, and pressing one says so. To turn one on later, switch it on under
**Authentication → Sign In / Providers**, then change its `ready: false` to `ready: true` in
`src/components/Login.jsx`. Each needs a client ID and secret. Supabase has a guide for
[Google](https://supabase.com/docs/guides/auth/social-login/auth-google) and for
[GitHub](https://supabase.com/docs/guides/auth/social-login/auth-github). If you turned sign-ups off, log in with
the button once, **using the same email address** as your account, before you do that.

## Your data

- Stored in the `devnote_*` tables of your Supabase project. Each account can reach only its own rows.
- A free project is paused after about a week without use. Restore it from the Supabase dashboard.
- Export and import are under **Data Management**.
- Before an import or "Delete all data", a copy is saved in the `devnote_backups` table (the last 10 are kept).
  To restore one, save its `data` value as a `.json` file and import it.
- **Coming from the first version?** Import its `data/devnote.json` file. Do not upload that file to GitHub.

## Using a different Supabase project

This copy already knows its project (`src/project.js`). To use another one, open its **SQL Editor → New query**,
paste the whole of `supabase/schema.sql` and press **Run**, then put its **Project URL** and **publishable key**
in `src/project.js`. Never put the secret key there: the file is published with the app, and the build stops if
it finds one.

## Other commands

| Command | What it does |
|---|---|
| `npm start` | Builds the app and serves the built version on your computer |
| `npm test` | Quick tests. No Supabase needed |
| `npm run test:supabase` | Database and login tests. See the top of `tests/supabase.test.js`; use a throwaway project |
| `node tests/e2e.mjs` | Browser tests at six screen sizes. Needs Playwright; see the top of the file |

## Layout

```
src/            React app: pages/, components/, lib/, styles.css
src/backend/    Logging in and reading and saving data, straight to Supabase
shared/         Field definitions and checks
public/         Icons and the files that make it installable
supabase/       schema.sql
vercel.json     Vercel settings
tests/
```

## Shortcuts

Ctrl/⌘ K search, N new task, Ctrl/⌘ Enter save a form, Esc close.
