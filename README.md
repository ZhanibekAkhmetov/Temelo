<p align="center">
  <img src="assets/branding/temelo-logo.png" width="128" alt="Temelo">
</p>

<h1 align="center">Temelo</h1>

<p align="center">
  A local-first mobile timetable app for students.<br>
  <sub>Android and web · Expo / React Native · Spring Boot share-link service · offline, no account</sub>
</p>

<p align="center">
  <b><a href="https://temelo.zhanik.workers.dev">Open the web app →</a></b>
  &nbsp;·&nbsp;
  <a href="#try-temelo-beta-2">Android APK</a>
  &nbsp;·&nbsp;
  <a href="https://temelo-server.onrender.com/swagger-ui.html">Server API (Swagger UI)</a>
</p>

Temelo is a mobile-first, local-first timetable app for school and university
students.

Academic schedules are built from repeated lesson periods, so Temelo asks for
that structure once — start of the academic day, lesson length, break length,
number of periods — and then lets classes be placed into the resulting grid.
Creating a class is a tap on an empty slot, a name, and save; start and end
times never have to be typed again. Everything is stored on the device in
SQLite, and the app works with no account and no network connection.

The project started as a personal utility and is being developed into a
standalone mobile application and a portfolio piece.

## Current status

**Beta 2 (version 0.2.0)** is the latest release. It builds on Beta 1 with
three changes that came out of tester feedback:

- **Overlapping classes.** Two or more classes can share a time slot on
  purpose, after the user confirms the clash. Each stays reachable on its own.
- **Chosen start dates.** A weekly or every-two-weeks class can start on a
  date the user picks instead of with the timetable.
- **Any set of weekdays.** A timetable shows any combination of days. Hiding
  a day keeps its classes, and showing it again brings them back.

Everything Beta 1 introduced is still there: onboarding and generated periods,
the weekly timetable, SQLite persistence with versioned migrations, recurring
classes with occurrence-level exceptions, one active timetable plus archived
ones, local class reminders, `.temelo` backup and transfer, one-way `.ics`
calendar export, light/dark themes, and English, Russian and German
localization. Updating from Beta 1 keeps existing timetables.

Android is the platform it is developed and tested on. It has **not** been
released to Google Play or the App Store, and there is no cloud sync or account
system.

**The web version is live at https://temelo.zhanik.workers.dev** (milestone
14). The same app runs in a browser, storing its data locally in the browser.
On a phone-sized screen it
is laid out like the phone app and can be added to the home screen — the way to
use Temelo on an iPhone; from 1024 px wide it has a desktop layout, with the
app menu as a sidebar and dialogs over the week instead of full-screen pages.
On every platform the ≡ menu holds the same settings. Timetables move between
the phone and the browser as `.temelo` files or share links. It is hosted on
Cloudflare Workers, with the share-link server on Render and its database on
Neon ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)), and runs locally with
`npm run web`. Reminders are phone-only. See
[docs/BETA2_RELEASE_NOTES.md](docs/BETA2_RELEASE_NOTES.md) for what Beta 2
changes, and [docs/BETA1_RELEASE_NOTES.md](docs/BETA1_RELEASE_NOTES.md) for
the first release.

## Try Temelo Beta 2

Download **[Temelo-Beta-2.apk](https://github.com/ZhanibekAkhmetov/Temelo/releases/download/v0.2.0-beta.1/Temelo-Beta-2.apk)**

Release notes: [Temelo Beta 2](https://github.com/ZhanibekAkhmetov/Temelo/releases/tag/v0.2.0-beta.1)

To install it on an Android phone:

1. Download `Temelo-Beta-2.apk`.
2. Open the file. Android will ask whether to allow installing apps from whichever browser or files app you downloaded it with; allow it there, then continue.
3. Installing over Beta 1 or an earlier Temelo build keeps your timetables. Don't uninstall first.

This is a **test build distributed as a file, not a Play Store release**, which is why Android asks. It needs no account and no network connection. Uninstalling removes its data, so export a `.temelo` file first if you want to keep a timetable.

Earlier releases: [Temelo Beta 1](https://github.com/ZhanibekAkhmetov/Temelo/releases/tag/v0.1.0-beta.2) (version 0.1.0), still available from its release page.


## Screenshots

A look at Temelo's timetable, class editing, and recurring scheduling.

| Dark theme | Light theme |
| --- | --- |
| <img src="docs/screenshots/timetable-dark.jpg" width="240" alt="Temelo weekly timetable in dark mode"> | <img src="docs/screenshots/timetable-light.jpg" width="240" alt="Temelo weekly timetable in light mode"> |

| Class editor | Recurring edits |
| --- | --- |
| <img src="docs/screenshots/class-editor.jpg" width="240" alt="Temelo class editor and color picker"> | <img src="docs/screenshots/recurrence-scope.jpg" width="240" alt="Temelo recurring edit scope chooser"> |

## Features

**Setup**

- Setup in two steps: the timetable's name, the date it starts on and which
  days it has classes on, then the academic day (day start, lesson duration,
  break duration, number of periods). There is no end date and no term to
  name, so nothing in the app stops because of a date the user was asked to
  guess.
- Periods are generated from the academic-day configuration, with a live
  preview of the resulting day while the values are being chosen.
- Any set of weekdays can be shown — Mon–Fri, Mon/Wed/Fri, the whole week.
  Hiding a day only hides it from the grid; its classes and reminders stay.
- The name, the days shown and the academic day can all be changed later from
  the timetable's own screen. Changing the academic day regenerates the periods
  and clears the timetable, which the app asks about first; editing an
  individual period's time is not implemented yet.

**Timetable**

- A weekly grid showing one dated week at a time, in either a vertical layout
  (days across, periods down) or a transposed horizontal layout, selectable in
  the app menu. The ≡ menu also holds a month to jump to any week, the days
  shown, appearance, language and the default reminder.
- The vertical layout is a single Reanimated / Gesture Handler surface: week
  paging by swipe, vertical scrolling, pinch zoom of the time scale, and
  long-press move and resize of classes, all axis-locked and driven on the UI
  thread. The horizontal layout changes week with the header arrows, since its
  own horizontal scroll owns sideways gestures.
- Classes can span consecutive periods; placement stays period-aligned rather
  than free-form by design.

**Classes and recurrence**

- Quick creation: tap an empty slot, enter a name, save. Room, teacher, notes,
  colour, reminder and recurrence are optional and editable later.
- Weekly, every-two-weeks, and one-time recurrence. A repeating class is
  open-ended: it runs until it is changed or deleted, rather than until a date.
  Recurrence is still resolved lazily over the visible or reminder range, so
  "indefinitely" costs no stored records.
- Conflict checking resolves recurrence onto concrete dates, so two alternating
  biweekly classes can share the same weekday and period without being treated
  as a clash. A real overlap is a warning, not a refusal: the user can keep two
  classes in one slot on purpose, drawn side by side and each reachable on its
  own.
- A repeating class starts with the timetable, or on a date the user picks;
  nothing of it is shown, reminded about or exported before that date.
- Edits to a repeating class ask what they apply to: **Only this occurrence**,
  **This and future occurrences**, or **All occurrences** — implemented as
  per-occurrence exceptions and series splitting rather than duplicated
  records, so a later series-wide edit still reaches fields an occurrence did
  not deliberately override.
- Per-class colours from a fixed palette, editable with the same recurrence
  scopes as any other field.

**Reminders**

- Local notifications a configurable number of minutes before a class, with a
  default lead time for new classes and a per-class override.
- The schedule is recomputed from the persisted timetable and reconciled with
  what the OS already has, on a rolling two-week horizon, with a persisted
  ledger so a reminder is not delivered twice across restarts. Delivery is
  best-effort: these are ordinary local notifications, subject to permission
  and to the platform's own delivery behaviour.

**Sharing and backup**

- Any timetable — the current one or an archived one — exports to a `.temelo`
  file through the Android share sheet, so it can be sent by message, mail,
  Drive or Quick Share, or simply kept as a backup.
- The same **Share / Export** action also exports to a calendar: an `.ics` file
  for a date range you pick, which Google Calendar, Samsung Calendar, Apple
  Calendar and anything else standards-compliant can import. Every meeting in
  the range is written out individually — moved lessons at their new date,
  cancelled ones left out — so the calendar shows exactly what Temelo shows.
  It is a **one-time copy**: it does not update afterwards, Temelo never reads
  a calendar file back, and no calendar permission is asked for.
- Importing one is the reverse, and starts inside Temelo: pick the file, read a
  preview of what is in it, confirm. Nothing is written before that, so a file
  that is not a Temelo timetable changes nothing.
- An import is always a **new local copy** with fresh ids. Importing your own
  backup while the original is still on the device is safe, and so is importing
  the same file twice — you get two timetables, not a collision. Reminder lead
  times travel; reminder history and notification identity deliberately do not.
- The file carries the timetable and nothing else: not your appearance,
  language or default reminder, not reminder history, and no SQLite metadata.
- An import never displaces what you are using. With a timetable active it
  joins the archived ones; with none, it becomes the active timetable.

**Persistence and preferences**

- SQLite (`expo-sqlite`) as the source of truth, with ordered migrations keyed
  off `PRAGMA user_version`, WAL, foreign keys, and hydration gated before the
  first render.
- Appearance preference: system, light, or dark.
- Language: English, Russian or German, following the device's preferred
  languages by default, with a manual override.

Not yet implemented: picking an existing course when creating a second
placement, opening a `.temelo` from outside the app ("Open with Temelo"),
calendar *synchronization* (export is one-way and there is no `.ics` import),
and accounts.

## Technology

Versions are read from [package.json](package.json):

- Expo `~57.0.11` with Expo Router `~57.0.11` (file-based, typed routes)
- React Native `0.86.2`, React `19.2.3`, React Compiler enabled
- TypeScript `~6.0.3` in strict mode
- `expo-sqlite` `~57.0.2` for persistence
- `expo-file-system` `~57.0.7` for reading and writing `.temelo` and `.ics`
  files, and for its own native document picker
- `expo-sharing` `~57.0.19` for the Android share sheet
- `react-native-gesture-handler` `~2.32.0` and `react-native-reanimated`
  `4.5.1` for the timetable surface
- `expo-notifications` `~57.0.9` for class reminders
- `expo-localization` `~57.0.1` for device language detection
- `expo-dev-client` `~57.0.10`
- `react-native-web` `~0.21.0` for the web version, where `expo-sqlite`
  runs as WebAssembly in the browser

The optional server in [server/](server/) is a separate Java project, with its
versions in [server/pom.xml](server/pom.xml): Java 21, Spring Boot `4.2.0`
(Spring Web MVC, Bean Validation, Spring Data JPA), PostgreSQL 18 with Flyway
migrations, an OpenAPI description with Swagger UI (springdoc-openapi), and
JUnit 5 with MockMvc and Testcontainers for its tests.

The app runs from an Expo **development build**, not Expo Go: it depends on
native modules (SQLite, notifications, localization, Reanimated, Gesture
Handler) that Expo Go does not include.

## Architecture

Details are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); the short version:

- **Local-first.** Everything needed to use the app lives on the device. The
  app depends on no backend; the Spring Boot service in [server/](server/) is
  optional and only for sharing a timetable as a link.
- **SQLite behind a repository boundary.** Screens never touch storage; all
  reads and writes go through [src/storage/](src/storage/), which loads the
  whole timetable at boot and saves diffs in a single transaction, because one
  recurring edit can touch several records at once.
- **Versioned migrations.** Schema changes are appended as new migrations and
  never edited in place once shipped.
- **Domain logic is plain TypeScript.** [src/domain/](src/domain/) imports no
  React and no React Native primitives: courses, placements and occurrence
  exceptions, recurrence resolution onto real dates, conflict checking,
  edit-scope drafting, and reminder planning all live there.
- **Local time, not UTC.** Recurring lesson times are a local weekday plus
  `HH:mm`, never a UTC timestamp.
- **One active timetable, any number of archived ones.** The active timetable
  lives in the normalised working tables, so no read or write anywhere in the
  app had to learn about multiple timetables; an archived one is a single
  validated, versioned JSON snapshot, and archiving or restoring is one atomic
  swap between the two.
- **A file is another place to put a snapshot.** Export wraps the very same
  validated `TimetableSnapshot` an archive holds in a small versioned envelope;
  import validates it with the same validator a restore uses, and only then
  re-identifies every record. There is one definition of what a timetable is,
  not a second one for files.
- **Sync-ready records.** Device-generated string IDs plus
  `createdAt`/`updatedAt`/`deletedAt`, so a future sync layer has what it needs
  without a data migration.
- **Reminders are derived, not tracked.** The next fortnight's notifications
  are recomputed from the stored timetable and reconciled with the OS, so no
  bookkeeping can drift out of step with a move, a split series, a deletion, or
  a whole timetable being archived — only the active timetable is ever the
  input, so an archived one stops reminding without any code that knows what
  archiving is.

## Getting started

Prerequisites: Node.js and npm, plus an Android device or emulator. Developed
on Node 22; `npm test` in particular relies on Node's built-in test runner,
SQLite and TypeScript stripping, so it needs Node 22 or newer.

```bash
git clone <repository-url>
cd Temelo
npm ci
```

Temelo needs a development build to run. If you do not have one installed:

```bash
npm install -g eas-cli
eas login
eas build --profile development --platform android
```

Install the resulting build on the device, then start Metro:

```bash
npx expo start --dev-client
```

Open the app from the installed development build. The phone and the computer
must be able to reach each other on the same local network.

### Web version

```bash
npm run web
```

Opens the app in a browser at the address Metro prints. The web build stores
its data in the browser's private file storage, which needs a cross-origin
isolated page; [metro.config.js](metro.config.js) sends the two headers that
make the dev server's page isolated, and the host sends the same two from
[public/_headers](public/_headers). Temelo can be open in one tab at a time.
Windows 1024 px and wider get the desktop layout.

```bash
npm run build:web   # the static build in dist/, as the host deploys it
npx wrangler dev    # serve dist/ as Cloudflare does: headers, share-link route, 404 page
```

### Server (optional)

The share-link service in [server/](server/) needs a JDK 21 and a running
Docker (Docker Desktop on Windows and macOS); the Maven wrapper brings Maven,
and PostgreSQL runs in a container. From `server/`:

```bash
docker compose up -d --wait   # PostgreSQL 18 on 127.0.0.1:5433
./mvnw spring-boot:run        # http://localhost:8080/swagger-ui.html
./mvnw test                   # JUnit 5, MockMvc, Testcontainers

# or the whole service as the host runs it, image and database, in one command:
docker compose --profile server up -d --build --wait
```

On Windows, `mvnw.cmd` takes the place of `./mvnw`. The API stores a shared
`.temelo` file for two weeks and returns it by id. Details in
[server/README.md](server/README.md); hosting it in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

**Share links** appear in the app only when it is built with a server address.
Copy [.env.example](.env.example) to `.env.local` (gitignored) and restart
`npm run web`: `EXPO_PUBLIC_TEMELO_SERVER_URL=http://localhost:8080` is
enough for the web build. A phone on the same Wi-Fi needs the computer's LAN
address instead of `localhost`, plus `EXPO_PUBLIC_TEMELO_WEB_URL` for the
links it makes; a development build allows plain `http`.

On Android, a tapped share link opens the installed app (App Links):
[app.config.ts](app.config.ts) adds the intent filter for the web address
that [eas.json](eas.json) gives every build profile, and the web build serves
[public/.well-known/assetlinks.json](public/.well-known/assetlinks.json).
Android verifies the domain against the live site when the app is
installed.

### Development notes

Ordinary JavaScript/TypeScript changes reload straight through Metro. Adding or
upgrading a native dependency, or changing native configuration in
[app.json](app.json), requires a **new development build** — an existing one
will not pick those up.

Checks:

```bash
npm run lint        # expo lint
npx tsc --noEmit    # TypeScript, strict
npm test            # domain, storage and architecture tests
npm run test:watch  # re-run on change
npm run test:coverage
```

`npm test` runs the suites under [tests/](tests/) on Node's built-in test
runner (`node --test`), with no test dependency installed. A small resolve
hook maps the `@/` alias and points `expo-sqlite` at Node's own SQLite, so
the real migrations, repository and file formats run unchanged.

What the tests cover is everything below the screens: `src/domain/`,
`src/storage/`, the file formats, the grid geometry and paging, and the
architecture rules. They never render a screen or a component, so a change to
`src/app/` or to a component cannot fail them — and `npm run test:watch` does
not re-run for one, because no test depends on that file. Screens are checked
by `npx tsc --noEmit` and `npm run lint`, which catch type and syntax errors
but not something that is valid code yet wrong on screen, and by running the
app.

## Android builds

Build profiles are defined in [eas.json](eas.json):

| Profile | Purpose |
| --- | --- |
| `development` | Development client — requires a running Metro server |
| `preview` | Internal distribution — a standalone installable **APK** |
| `production` | Store-oriented build (AAB), with remote version auto-increment |

```bash
eas build --profile development --platform android   # dev client
eas build --profile preview --platform android       # standalone APK
```

A development-client build is not usable on its own: it loads its JavaScript
from Metro. The `preview` profile is the one that produces a build a tester can
install and open without a development machine — it sets
`android.buildType: "apk"` explicitly, because the file attached to a GitHub
Release has to be something a phone can open, not an app bundle.

Versions: `app.json` holds the user-facing `version` (`versionName` on
Android). The Android `versionCode` is **not** in the repository —
`eas.json` sets `appVersionSource: "remote"`, so EAS keeps it, and both
`preview` and `production` auto-increment it. That is what makes each build
install over the last one.

## Roadmap

The full milestone history is in [docs/ROADMAP.md](docs/ROADMAP.md).

**Done** — onboarding and generated periods; the weekly grid with gestures,
pinch zoom and week paging; quick class creation and editing; weekly, biweekly
and one-time recurrence with edit scopes and occurrence exceptions; SQLite
persistence with migrations; the timetable lifecycle (one active timetable plus
archived ones); `.temelo` export, sharing and import; one-way `.ics` calendar
export over a chosen date range; local class reminders; themes; English,
Russian and German localization.

**Released** — Beta 1 (0.1.0), the first standalone offline Android build;
Beta 2 (0.2.0), adding intentional overlapping classes, chosen start dates for
repeating classes, and any set of visible weekdays.

**In progress** — milestone 14: the web version and its desktop layout are
done, the tests run on Node's built-in test runner, and a timetable can be
shared as a link through the optional Spring Boot server in `server/`. Both are
live — the web app on Cloudflare, the server on Render with its database on
Neon ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)); next is the Beta 3 Android
build (see [docs/ROADMAP.md](docs/ROADMAP.md)).

**Later, not committed to** — reusing an existing course across placements,
two-way calendar synchronization, optional account-based synchronization, and
possible store distribution.

## Repository structure

```
src/
  app/          Expo Router routes and layouts only
  components/   Reusable UI: fields, pickers, form sections, boot gate
  domain/       Pure TypeScript: recurrence, occurrences, conflicts,
                edit scopes, dates, reminder planning
  features/     Feature UI and logic: timetable surface, reminders,
                the app menu (phone drawer, desktop sidebar), the desktop
                toolbar, dev-only diagnostics
  i18n/         Translations (en/ru/de), locale detection, formatting
  state/        App state provider and defaults
  storage/      SQLite: database, schema, migrations, repository, and the
                file formats (`.temelo`, `.ics`)
  theme/        Design tokens, appearance preference, class colours
  types/        Shared model types
  util/         Native-module wrappers (notifications, haptics, files),
                each with a `.web.ts` twin for the browser
docs/           PRODUCT.md, ARCHITECTURE.md, ROADMAP.md, DEPLOYMENT.md,
                BETA1_RELEASE_NOTES.md, BETA2_RELEASE_NOTES.md
tests/          Domain, storage and architecture tests (node --test)
server/         Optional Spring Boot share-link service (Java 21, Maven,
                PostgreSQL via Docker Compose, Dockerfile) — its own README
                and tests
public/         Files the web build serves as they are: manifest, icons,
                assetlinks.json, and the host's _headers and _redirects
wrangler.jsonc  Cloudflare Workers config for the web app
render.yaml     Render Blueprint for the server
assets/         branding/ holds the Temelo mark and the icon, adaptive-icon,
                monochrome, notification and splash assets derived from it
```

## License

MIT — see [LICENSE](LICENSE).
