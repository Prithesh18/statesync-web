# StateSync Web: Websites That Resume Themselves

StateSync Web is a local-first web app that saves unfinished work automatically and restores it after a refresh, a closed browser, a lost internet connection, or when you open it on another device. It restores more than text: you come back to the same workspace, with the same task status and the cursor and scroll position where you left them.

Built by Prithesh Devadiga for the SpectoV National Hackathon (SNH '26), Web Development track, challenge "StateSync Web".

- **Live app:** https://statesync-web.vercel.app
- **Source code:** https://github.com/Prithesh18/statesync-web

## What it does

| Challenge requirement | How StateSync Web handles it |
|---|---|
| Capture working state | Title, notes, task status, the open workspace, cursor position and editor scroll position are all saved. |
| Automatic saving | Every change is written to IndexedDB about half a second after you stop typing. No save button. |
| Offline support | A service worker caches the app, so it opens with no internet. IndexedDB keeps your data, so you can keep editing offline. |
| Cross-device sync | Supabase stores each user's workspaces. Changes upload when online and other devices pick them up within seconds. |
| Conflict handling | Each workspace tracks which cloud version it last saw. If two devices edit the same workspace, neither side is overwritten. A side-by-side screen lets you keep yours, keep the other, or keep both. |
| Recovery | Refreshing, closing the browser or losing the connection never loses work. |
| Workflow restoration | The app reopens the workspace you were in, at the cursor and scroll position you left. |
| Last saved / synced time | Shown in the header, together with Online / Offline, Saved locally and Synced / waiting / conflict badges. |

Extras: a multi-workspace dashboard, and **version history** with preview and restore (it also lets you recover text after resolving a conflict).

## Try it

1. Open the live app and create an account (email and password).
2. Create a workspace, type some text, and refresh the page.
3. Turn off your network (browser DevTools: Network, Offline), keep editing, then turn it back on and watch the badge change to Synced.
4. Sign in with the same account on another device or private window and see the same workspaces.
5. Edit the same workspace offline in two windows, reconnect, and resolve the conflict.

## Tech stack

- React + Vite, JavaScript, CSS
- IndexedDB for local autosave and offline data
- Service worker for offline app loading
- Supabase (Auth, Postgres, Row Level Security) for login, cloud storage and version history
- GitHub and Vercel for source control and hosting

## How it works

**Local first.** The browser is the main copy of your data. Every edit goes to IndexedDB first, so the app never waits for the network.

**Workflow restoration.** The open workspace is remembered, and each workspace stores its cursor and scroll position. On load the editor is focused and put back exactly where you left it. These positions stay on each device and do not count as edits.

**Offline app.** The service worker serves the page network-first (so updates arrive) and falls back to its cached copy when offline. JavaScript and CSS files are served cache-first. After each online load, the page also saves the files it used, so the cache always matches the running version.

**Sync.** Each workspace has two numbers: `version` (goes up on every local edit) and `syncedVersion` (the cloud version last agreed on). A workspace with different numbers has changes waiting to upload.
- Push: new workspaces are inserted. Changed ones are updated only if the cloud still holds the version this device last saw.
- Pull: every 5 seconds the app downloads the user's workspaces and merges them. A workspace with no local changes takes the cloud version.
- Deleting is a flag (`deleted`), so deletions sync like any other edit, even after being offline.

**Conflicts.** If the cloud changed while the device also has unsynced edits, the workspace is marked as a conflict and both versions are kept. The user chooses to keep their version, the other version, or both (the local version is saved as a new "(my copy)" workspace).

**Version history.** A database trigger saves a copy of a workspace into `workspace_versions` every time it changes in the cloud. The History screen lists these, previews any of them, and restores one as a new edit.

**Security.** Row Level Security restricts every table so users can only read and change their own rows. The browser only ever holds the Supabase publishable key.

## Run it locally

You need Node.js 20.19+ (or 22.12+) and a free Supabase project.

```bash
git clone https://github.com/Prithesh18/statesync-web.git
cd statesync-web
npm install
```

1. Create a Supabase project and run `supabase/schema.sql` in the SQL Editor.
2. In Authentication, Sign In / Providers, Email, turn off "Confirm email" for easy testing.
3. Create a file named `.env.local` in the project root:

```
VITE_SUPABASE_URL=https://YOUR-PROJECT-ID.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR-PUBLISHABLE-KEY
```

4. Start the dev server:

```bash
npm run dev
```

The service worker only runs in the production build. To test offline loading:

```bash
npm run build
npm run preview
```

Open the preview address while online, refresh once, then go offline and reload.

## Project structure

```
public/sw.js                 service worker (offline app)
src/main.jsx                 app entry, registers the service worker
src/AuthGate.jsx             shows sign-in or the app
src/Auth.jsx, useAuth.js     login, sign-up and session handling
src/App.jsx                  the workspace dashboard and editor
src/db.js                    IndexedDB helpers
src/workspace.js             workspace shape and helpers
src/sync.js, useSync.js      cloud push, pull and merge
src/ConflictManager.jsx,
    ConflictDialog.jsx       conflict banner and side-by-side screen
src/VersionHistory.jsx,
    history.js               version history and restore
src/useOnlineStatus.js       online / offline detection
src/supabaseClient.js        Supabase connection
supabase/schema.sql          database tables, security rules, history trigger
```

## Known limitations

- Changes from other devices arrive by checking every 5 seconds, not instantly (Supabase Realtime could replace this).
- After about an hour offline, the login token needs internet to refresh. The app still opens because it remembers the last user.
- Version history needs an internet connection and lists only versions that reached the cloud.
- The app must be opened once online (and refreshed once) after each deployment before it can open offline.
- Choosing "Keep my version" replaces the cloud copy. The replaced version stays in version history.

## Ideas for later

Realtime updates, an install-to-home-screen icon, sharing a workspace between users, rich-text editing, and pruning old history.
