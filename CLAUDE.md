@AGENTS.md

# Temelo — repository instructions

Temelo is a mobile-first, local-first timetable app for school/university
students. Full product definition: [docs/PRODUCT.md](docs/PRODUCT.md).
Architecture rules and rationale: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Milestone plan: [docs/ROADMAP.md](docs/ROADMAP.md).

## Stack

Expo `~57.0.9`, React Native `0.86.2`, React `19.2.3`, TypeScript `~6.0.3`
(strict), Expo Router `~57.0.9`, Expo Dev Client. Verify exact versions in
[package.json](package.json) before assuming — do not guess. Runs via a
development build, not Expo Go. The optional server in `server/` is Java 21
and Spring Boot `4.2.0` — versions in [server/pom.xml](server/pom.xml).

## Commands

- `npx expo start --dev-client` — run the app (phone and computer must share
  a local network)
- `npm run web` — run the web build in a browser (milestone 14; platform
  edges are `.web.ts` twins of `src/util/` wrappers — see "Web build" in
  [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md))
- `npm run build:web` — the static web export in `dist/` (plus `404.html`),
  as Cloudflare Workers Builds deploys it; `npx wrangler dev` serves it with
  the host's headers, share-link route and 404 page (milestone 14.9; hosting
  steps in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md))
- `npm run lint` — lint (`expo lint`); run after code changes
- `npm test` — the test suites in `tests/` (geometry, navigation, storage,
  lifecycle, transfer, calendar, overlaps, series start, visible weekdays,
  share links, app links, web app, architecture), on Node's built-in test
  runner against Node's own SQLite.
  No test dependency is installed. Must stay green. `npm run test:watch` and
  `npm run test:coverage` exist too.

Server (`server/`, milestone 14; Java 21, Spring Boot 4.2, run from
`server/`, Docker Desktop must be running; `mvnw.cmd` on Windows):

- `docker compose up -d --wait` — development PostgreSQL 18 on
  `127.0.0.1:5433` (`TEMELO_DB_PORT` moves it); `docker compose down` stops it
- `./mvnw spring-boot:run` — the server on `http://localhost:8080`
  (Swagger UI at `/swagger-ui.html`; `POST /api/shares`,
  `GET /api/shares/{id}`, `GET /api/health`, `GET /api/health/live`);
  `./mvnw spring-boot:test-run` runs it against a throwaway Testcontainers
  database instead
- `docker compose --profile server up -d --build --wait` — the server's
  Docker image (`server/Dockerfile`, what Render builds) beside its database
- `./mvnw test` — JUnit 5 + MockMvc + Testcontainers; must stay green after
  any server change (the image build skips the tests)

## Architecture boundaries

- `server/` is a separate, optional Maven project. The app never depends on
  it, imports from it or needs it running; its dependencies live only in
  `server/pom.xml`. Flyway owns the server schema (`ddl-auto=validate`);
  shipped migrations are never edited.
- A share link stores a `.temelo` file as uploaded. The server checks only
  the envelope (`TemeloEnvelopeValidator`, mirroring `parseTemeloFile` up to
  the snapshot) — never a second Java definition of a timetable — and the app
  validates and clone-imports whatever it downloads, like any `.temelo` file.
  Refusal `reason` codes are API: don't change published ones
  (`rate-limited` 429 joined them in 14.9).
- Hosting (14.9, [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)): the web app on
  Cloudflare Workers (`wrangler.jsonc`, Worker `temelo` — the name is the
  address `eas.json` and App Links use), the server on Render
  (`render.yaml`), its database on Neon. Database credentials are entered in
  Render's dashboard (`sync: false`), never committed. The isolation header
  is `Cross-Origin-Embedder-Policy: require-corp` in `metro.config.js` and
  `public/_headers` alike — not `credentialless`, which Safari ignores — so
  the app must load no cross-origin subresource without CORS/CORP. The
  share-link rewrite in `public/_redirects` targets `/shared/%5Bid%5D`
  (unencoded, the host redirects and the id is lost). Frequent checks hit
  `/api/health/live`, never `/api/health`, which wakes the database.
- The web app runs in one tab at a time, the newest: a new tab asks the
  holder to hand over, and the holder closes its database and *reloads*
  (`util/storageClaim.web.ts`) — only unloading releases `expo-sqlite`'s file
  handles. Never open the database in a tab before the handover completes.
- Share links in the app are off unless `EXPO_PUBLIC_TEMELO_SERVER_URL` (and on
  a phone `EXPO_PUBLIC_TEMELO_WEB_URL`) is set at build time — see
  `.env.example`; without them no screen may mention a network. A link is a
  web-app address `<web app>/shared/<id>`. The network is reached only through
  `src/util/shareLinkApi.ts`, and every download goes through
  `useImportTimetable` → `previewTimetableFile` → the cloning import, like a
  file.
- Android App Links: `app.config.ts` derives the `autoVerify` intent filter
  for `<web host>/shared/*` from `EXPO_PUBLIC_TEMELO_WEB_URL` (set per build
  profile in `eas.json`); `public/.well-known/assetlinks.json` lists the
  signing-key fingerprints. Changing the domain or the signing key means
  updating both and a new native build. A tapped link lands on the same
  `app/shared/[id].tsx` route as on the web.
- `src/app/` — Expo Router routes and layouts ONLY, no substantial logic.
- Reusable UI components live outside `src/app` (e.g. `src/components/`).
- Domain logic (`src/domain/`) must not import React or RN UI primitives.
- Persistence is accessed only through a storage/repository boundary, never
  directly from screens.
- Don't duplicate application data unnecessarily in a global store.
- Recurring lesson times: local weekday + `HH:mm`, not UTC timestamps.
- A series' date range is modeled separately from its recurring local lesson
  time. A repeating series is open-ended (`OPEN_ENDED_DATE` in
  `domain/recurrence`); a real end date on one means it genuinely stops
  there, which in practice means a "this and future" edit split it.
- `startsOn` is always a per-series parity anchor; nothing global anchors
  biweekly recurrence. It is also the series' first date only when
  `startsWithTimetable` is false (a split's later half, or a start the user
  picked in the editor). Otherwise the series reaches back as far as the
  timetable does — see `seriesLowerBound` in `domain/recurrence`.
- One active timetable lives in the normalised working tables; archived ones
  are versioned JSON snapshots in `archived_timetables`. Archive, restore,
  create-new and import are atomic swaps in `storage/timetableLifecycle`.
- A `.temelo` file is a `TimetableSnapshot` in a versioned envelope
  (`storage/timetableFile`) — never a second representation of a timetable.
  Validate an incoming one with the same snapshot validator a restore uses,
  and never write anything before the user has confirmed the preview.
- Importing always clones: every id is replaced with a device-generated one
  and references remapped, because a file may come from this very device and
  a shared placement id would also mean a shared reminder identity.
- `expo-file-system` and `expo-sharing` are reached only through
  `src/util/timetableFiles.ts`; nothing above it names a native file module,
  and nothing in it knows what a timetable is.
- Records intended to be future-sync-able use device-generated string IDs
  plus `createdAt`/`updatedAt`/`deletedAt`.
- Web: a platform edge in `src/util/` gets a `.web.ts` twin typed
  `typeof Native.x` against the native file and importing no module at
  runtime (`tests/architecture.test.mjs`, test AC). The desktop layout is
  gated on `useIsDesktop()` (web and ≥ 1024 px); every desktop-only change
  must leave the phone app — native, and narrow web — exactly as it was.
- One app menu (`features/menu/AppMenu`): the desktop sidebar and the phone's
  drawer (≡ on the week) draw the same component. A setting that is one choice
  goes in it, never in a second place; there is no Settings screen (the old
  route is the dev-only `/developer`). `tests/webApp.test.ts` guards this.
- Web shell: `src/app/+html.tsx` (viewport-fit, manifest, home-screen icon),
  `public/manifest.webmanifest` and `public/icons/`. Platform style
  differences go through `theme/shadow` (`boxShadow` on web) and `theme/text`
  (16 px inputs on web, hyphenated class names); don't reintroduce `shadow*`
  props or the `pointerEvents` prop.

## Product defaults worth remembering

- Adding a class = tap empty slot → name → save. Defaults to open-ended
  weekly recurrence; room/teacher/notes/recurrence/appearance are optional and
  editable later.
- Setup order: timetable (name, starts on, days shown) → academic day (start
  time, lesson/break duration, slot count), then the timetable is created.
  Generated slots must stay individually editable.
- A timetable has one start date ("Starts on", stored as v6's `anchor_date`)
  and no end date. It is a lower bound on occurrences — nothing is drawn,
  clash-checked or reminded before it — never a re-anchor: changing it
  rewrites no placement. Moving it earlier extends every series that starts
  with the timetable into the new weeks. The calendar stays navigable before it.
- Naming a timetable is optional. A blank name becomes a localized default
  ("Timetable1", "Timetable2", … — the lowest free number), chosen only when
  creation commits.
- A repeating class starts with the timetable unless the user picks
  "Starts → On a chosen date" in the editor, which saves `startsOn` = that
  date and `startsWithTimetable` = false (no second recurrence system). A
  start change is whole-series only ("only this" and "this and future" are
  disabled), and untouched controls must leave every stored anchor as is.
  Parity and split anchors remain internal structure.
- Overlapping classes are allowed, but only after explicit confirmation.
  Every write path takes `allowOverlap`; without it a clash comes back with
  `overlapWith` and the UI asks via `ConfirmDialog`. Never merge, replace or
  drop a class because of an overlap, and don't re-ask for edits that don't
  change occupancy (`sameOccupancy`, `occupancyMayChange`).
- A timetable shows any non-empty set of weekdays (`Settings.visibleWeekdays`,
  migration v8). Hidden days are presentation only: classes, reminders and
  `.ics` export ignore them. `settings.weekend_mode` and the snapshot's
  `weekendMode` are still written as a legacy mirror (`weekendModeCovering`)
  so older builds can read new data — keep writing them.
- Lifecycle confirmations (archive, restore, delete, replace) use
  `ConfirmDialog`, never the platform `Alert`.
- There is no automatic archiving and no end date; archiving is always the
  user's explicit action.
- There is no user-facing "term", "semester start" or "semester end". Do not
  reintroduce one. A user who thinks in semesters names a timetable and
  archives it.
- There may legitimately be no active timetable. Every screen that draws
  timetable data must answer for `state.timetable === null`.
- A course is reusable across multiple placements.

## Coding rules

- No backend, auth, sync, calendar integration, or database until the
  corresponding roadmap milestone is actually being implemented.
- Do not add, remove, or upgrade dependencies without explicit instruction.
- Never run `npm audit fix --force`.
- Prefer small, reviewable changes.
- Run `npm run lint` after code-related changes, and `./mvnw test` in
  `server/` after server changes.

## Process rules

- Read the relevant existing files before editing them — don't assume.
- If a requirement is ambiguous or unstated, state the assumption you're
  making rather than silently inventing one.
- Never commit or push unless the user explicitly asks for it in that
  message.
