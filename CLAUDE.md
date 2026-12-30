# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Payola Reciept (the spelling is intentional, and `test/branding.test.js` enforces it) is a guest-first listening-royalty estimator: native ES modules in the browser, a dependency-free Node server, and optional Firebase accounts. There is no build step, bundler, framework or `npm install`.

## Commands

```sh
npm start                                   # http://localhost:3000; PORT=3001 npm start for another port
node --env-file=.env server.js              # npm start does NOT load .env

npm test                                    # unit/server tests (test/*.test.js, node:test)
node --test test/session.test.js            # one file
node --test --test-name-pattern="CSV quotes" test/reports.test.js   # one test
npm run check                               # node --check on each listed file; the only "lint"
```

CI and the Render build run only `npm test` and `npm run check`. The Node version is pinned in `.node-version`.

### Browser suites (optional, not in CI)

These need a running server and an external Playwright install:

```sh
TEST_URL=http://127.0.0.1:3000 PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs npm run test:browser
```

- The other suites are `test:features:browser`, `test:services:browser`, `test:navigation:browser` and `test:cloud:browser`. `test:cloud:browser` mocks only the Firebase adapter and defaults to port 3001; the rest default to 3000.
- `TEST_BROWSER=chromium|firefox|webkit` picks the engine. `test:browser:matrix` runs all five suites in all three.

### Firebase emulator suites

`test:rules` and `test:accounts:emulator` need the Firebase CLI, Java 21, and test packages installed outside the repo:

```sh
npm install --prefix /tmp/payola-firebase-tests --no-audit --no-fund firebase@13.2.0 @firebase/rules-unit-testing@6.0.0
FIREBASE_TEST_MODULES=/tmp/payola-firebase-tests/node_modules npm run test:rules
```

- `test:accounts:emulator` also needs the server and Playwright (default `TEST_URL` is port 3099). The installed `firebase` version must match the one in the CDN URLs in `firebase-client.js`.
- Run the two one after the other; they share ports 9099 and 8080.

## Adding a file

Files are not discovered automatically:

- **Browser module, stylesheet or asset:** add it to `publicFiles` in `server.js`, or it returns 404.
- **Any new `.js`/`.mjs`:** add it to the `check` script in `package.json`.
- **New page:** add the route to `pages` in `navigation.js` (the server imports the same map) and a matching `data-page` section in `index.html`.
- **New external origin:** extend the Content-Security-Policy in `server.js`. `apple.html` has its own wider policy.

## Architecture

**One in-memory session.** `app.js` holds all live state in module-level variables (`mode`, `records`, `manual`, filters, attribution) and renders `index.html`. `navigation.js` shows and hides `data-page` sections without reloading, so state survives page changes but not a refresh. History is never saved automatically. The only ways to keep it are a session download or an explicit cloud save.

**Modes.** `mode` is `sample`, `import` (Spotify export), `csv` (any mapped CSV, plus YouTube activity), `lastfm`, `manual`, or `routes` (service instructions, nothing loaded). It decides validation, pricing and disclosures throughout the code.

**Import pipeline.** `app.js` or `csv-guide.js` → `import-worker.js` → `import-job.js` → a normalizer (`lib.js` for Spotify, `csv-history.js`, `service-history.js` for YouTube) → `mergeRecords` in `lib.js`. The worker returns a complete staged result, and `app.js` commits it only after the user confirms. A rejected file must not change staged or live state. Deduplication is occurrence-aware across files, so repeats within one file are kept.

**Session format is the shared contract.** `session.js` (`sessionText`/`parseSession`) backs local downloads, cloud snapshots and session comparison. It rebuilds only known fields, so a new record or metadata field is silently dropped, or the session is rejected, until `validateSession` handles it. Record rules live in `validListeningRecord` in `lib.js`. Version 1 is the default and version 2 is multi-artist manual entry. The `payola-draft-session` identifier is legacy and must not be renamed.

**Accounts.** `accounts.js` runs the UI over three stores: `cloud.js` (full-history snapshot), `profile.js` (shared user profile) and `collection.js` (up to 20 saved receipt summaries, with its UI in `collection-ui.js`).

- The Firebase SDK loads from the CDN only after the user explicitly connects. Guests must make no external requests.
- Operations go through the single-flight `run()` and capture an identity `epoch`. Check it after every `await`, so a late result can't affect a different account.
- Cloud and receipt writes are version-checked transactions. Deletes leave a tombstone so stale devices are detected.
- `firestore.rules` repeats the client's limits (chunk count and size, receipt slots and fields). Change both together.

**Unsaved-work tracking.** `preservation.js` compares the current view's revision with the last download or cloud save. CSV, PNG and receipt saves don't count as backups. Anything holding a draft registers with `unsavedWork`.

**Server.** `server.js` serves the allowlist and a few JSON endpoints, and proxies Last.fm (`lastfm.js`) so the API key stays server-side. The rate limits are per process. The browser half is `lastfm-client.js`.

**Apple preview.** `apple.html` with `apple-client.js` is a separate experimental page, off by default. It shows recent items only and never feeds the dashboard or estimates.

## Product rules the code depends on

- Dollar estimates apply only to Spotify imports, Spotify manual counts, the sample, and Last.fm history that is confirmed as Spotify and opted into the scenario. Every CSV, including Spotify CSV, and every other service stays unpriced. The scenario opt-in is never restored from a session.
- Unknown duration is `null`. Never infer it from track length or treat it as zero.
- Dates are UTC. An included play needs valid metadata and, when the duration is known, at least 30 seconds.
- Service attribution is self-reported. Source and coverage disclosures must stay on receipts, PNGs and CSVs.
- Imported, restored and cloud data is untrusted. Escape it with `escapeHTML`, and use `csvCell` for CSV output.

## Production cautions

- The Firebase project is live and shared with a separate Job Tracker app. `firestore.rules` replaces the whole project's rules, including Job Tracker's, so publish only with the owner's approval.
- Don't deploy `firestore.indexes.json` as is: its empty `indexes` array could overwrite Job Tracker's indexes.
- The API key in `firebase-config.js` is a public web identifier, not a leaked secret (see `SECURITY.md`).
- Keep real listening exports out of the repo. `npm run validate:activity -- /absolute/path.json` checks a redacted YouTube export and prints counts only.

`ACCOUNTS.md`, `DEPLOYMENT.md`, `SECURITY.md` and `RELEASE-READINESS.md` have the details. They contain dated status notes that can contradict each other, so trust the newest entry and check the live state.
