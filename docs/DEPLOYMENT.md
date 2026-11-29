# Deploying Temelo

How the hosted Temelo is set up: the web app on Cloudflare, the share-link
server on Render, its database on Neon — all on free plans. Why it is built
this way is in [ARCHITECTURE.md](ARCHITECTURE.md), "Hosting".

| Part | Where | Address | Config in the repo |
|---|---|---|---|
| Web app | Cloudflare Workers (static assets) | `https://temelo.zhanik.workers.dev` | `wrangler.jsonc`, `public/_headers`, `public/_redirects`, `.node-version` |
| Server | Render, free web service (Docker) | `https://<service>.onrender.com` | `render.yaml`, `server/Dockerfile` |
| Database | Neon, free PostgreSQL 18 | — | none (secrets live in Render) |

Set them up in this order: the server needs the database's address, and the
web app is built with the server's address inside it.

The app never depends on any of this. Without a server it is the same
local-first app; only share links need one.

## 0. Before you start

- The code must be on GitHub's `main`: Render and Cloudflare build from it.
- Never paste a database password into a file in this repository, an issue
  or a chat. It goes into Render's dashboard and nowhere else.

## 1. Database — Neon

1. On [console.neon.tech](https://console.neon.tech), create a project:
   name `temelo`, region **AWS Europe Central 1 (Frankfurt)**, Postgres
   version **18**. Only "Postgres database" is needed; leave the other
   services off.
2. Open **Connect** on the project dashboard. Turn **Connection pooling
   off**, so the host has no `-pooler` in it — Flyway's migrations need one
   continuous session, which the pooler does not give.
3. From the connection string
   `postgresql://<user>:<password>@<host>/<database>?sslmode=require…`, note
   three values for Render:

   | Render variable | Value |
   |---|---|
   | `SPRING_DATASOURCE_URL` | `jdbc:postgresql://<host>/<database>?sslmode=require` |
   | `SPRING_DATASOURCE_USERNAME` | `<user>` |
   | `SPRING_DATASOURCE_PASSWORD` | `<password>` |

   The server creates its own table on first start (Flyway); there is
   nothing to run by hand.

## 2. Server — Render

1. On [dashboard.render.com](https://dashboard.render.com): **New →
   Blueprint**, connect the GitHub repository (allow Render's GitHub app to
   see it), branch `main`. Render reads `render.yaml`: one free web service,
   `temelo-server`, Docker, Frankfurt.
2. Enter the three database values from step 1 when asked, then **Deploy
   Blueprint**. The first build takes several minutes.
3. Check it: `https://<service>.onrender.com/api/health` answers
   `{"status":"UP","database":"UP"}`, and the bare address opens Swagger UI.
   Note the address — Render adds a suffix if `temelo-server` is taken.

If the health check says `"database":"DOWN"`, the three values are wrong (a
`-pooler` host, a missing `sslmode=require`, or a password copied with a
space). They are under the service's **Environment**; saving redeploys.

The free instance sleeps after 15 minutes without traffic and needs about a
minute to wake; the app waits up to 90 seconds and says so. To keep it awake
for visitors (optional): a free scheduler such as
[cron-job.org](https://cron-job.org) calling
`https://<service>.onrender.com/api/health/live` every 10 minutes. That path
does not touch the database, so Neon still sleeps when nobody uses it; one
always-on service fits in Render's 750 free hours a month.

## 3. Web app — Cloudflare

1. In the Cloudflare dashboard: **Workers & Pages → Create → Import a
   repository → GitHub**, choose the repository.
2. Settings:

   | Setting | Value |
   |---|---|
   | Project (Worker) name | `temelo` — must match `name` in `wrangler.jsonc`, and is what the address is made of |
   | Build command | `npm run build:web` |
   | Deploy command | `npx wrangler deploy` (the default) |
   | Root directory | `/` (the default) |

3. Under **Build variables** (not runtime variables — Expo bakes these into
   the bundle when it builds):

   | Variable | Value |
   |---|---|
   | `EXPO_PUBLIC_TEMELO_SERVER_URL` | `https://<service>.onrender.com` (no trailing slash) |
   | `EXPO_PUBLIC_TEMELO_WEB_URL` | `https://temelo.zhanik.workers.dev` |

4. **Save and Deploy**. From then on every push to `main` rebuilds the web
   app. Changing a build variable takes effect with the next build (retry
   the latest one from the Worker's **Deployments**).

## 4. Check it

- `https://temelo.zhanik.workers.dev` opens the setup; make a timetable,
  reload — it is still there.
- Make a share link from the web app and open it in another browser or on a
  phone: the preview appears, Import works.
- **Android** (a build with `EXPO_PUBLIC_TEMELO_WEB_URL` set, which every
  `eas.json` profile has): installed after the site is live, tapping a share
  link opens the app without asking. Settings → Apps → Temelo → Open by
  default lists `temelo.zhanik.workers.dev` as verified; or
  `adb shell pm get-app-links com.zhanibekakhmetov.temelo` says `verified`.
  A build installed before the site was live verifies again with
  `adb shell pm verify-app-links --re-verify com.zhanibekakhmetov.temelo`.
- **iPhone** (Safari): open the site, make a timetable, close Safari and
  open it again — it is still there. Share → Add to Home Screen opens it full
  screen with its icon. This is the one check no desktop browser can stand
  in for: WebKit's Windows build has no file storage at all.

## Updating

Push to `main`. Cloudflare rebuilds the web app every time; Render rebuilds
the server only when something under `server/` changed. A server change
should pass `./mvnw test` first — the image build skips the tests.

## The standalone Android build

A release build only talks to an `https` server, and reads the addresses
from `eas.json`, not `.env.local`: the `preview` and `production` profiles
set both `EXPO_PUBLIC_TEMELO_SERVER_URL` (the Render address) and
`EXPO_PUBLIC_TEMELO_WEB_URL`, and `tests/webApp.test.ts` checks the server
one is `https`. For a release, raise the version (`app.json` and
`package.json` `version`, and the beta's name in `about.version` in the three
translations), then:

```bash
eas build --platform android --profile preview   # an installable APK
```

Installed over the previous beta it keeps the user's data: same package,
same EAS signing key — also the key `assetlinks.json` names, so the new
build's App Links verify against the live site.

## Running the hosted setup locally

- The server as the host runs it: in `server/`,
  `docker compose --profile server up -d --build --wait` (image, database and
  all, on `http://localhost:8080`).
- The web app as the host serves it: `npm run build:web`, then
  `npx wrangler dev` (headers, the share-link route and the 404 page behave
  as on Cloudflare). Set the two `EXPO_PUBLIC_*` variables for that build;
  the server's `TEMELO_CORS_ALLOWED_ORIGINS` must include the page's origin
  (`http://localhost:8787` for `wrangler dev`).
