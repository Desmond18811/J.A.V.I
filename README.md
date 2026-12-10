# J.A.V.I

J.A.V.I (Job Application Virtual Intern) is a local-first job-search assistant. It finds roles, scores how well they fit your real profile, writes tailored applications from facts you verified, sends them through the right channel, and keeps track until you are hired. It also includes **Business Mode** for finding local businesses and pitching services.

The design rule is **quality at speed, not volume**: a truthful, tailored application sent early beats fifty generic ones, and it keeps your email reputation and job-site accounts intact.

> J.A.V.I is an early-stage, self-hosted project. Review mode is the default; the server enforces low sending caps and a fact guard. See [Known limitations](#known-limitations) before relying on it for a real search.

---

## What it does

| Area | Behaviour |
|---|---|
| **Job discovery** | Official APIs/feeds only: RemoteOK, RSS, Adzuna, and the public board APIs of Greenhouse, Lever, Ashby, Workable and SmartRecruiters. You can also paste links, import a spreadsheet of links, or add a career page. No job-board scraping. |
| **Matching** | Normalises and deduplicates postings, applies eligibility filters, and shows a real match score with reasons. |
| **Documents** | Tailored CV, application email, cover letter and proposal generated from your profile. A deterministic **fact guard** blocks invented numbers, skills and names; blocking output triggers one guided regeneration. |
| **Applying** | Email through your Gmail account, application forms in a **visible local browser** (default in dev), headless forms (production), or *assisted* mode for LinkedIn, Upwork, Indeed, Glassdoor, Jobberman and Fiverr, where J.A.V.I prepares everything and you submit. |
| **Needs-you loop** | When a CAPTCHA, login wall, unknown question or dry-run confirmation appears, the run parks as a task. Alerts go through Telegram (or a configured WhatsApp provider) with a one-tap signed answer link. |
| **Tracking** | Funnel dashboard, interview/offer states, notifications, CSV/XLSX export, daily caps, sending hours, suppression and a 90-day duplicate guard. |
| **Business Mode** | OpenStreetMap lead search, website audit, value estimate, three-tier pricing, fact-guarded pitch, and call/walk-in/objection scripts. You send the first message yourself. |

LinkedIn, Upwork, Indeed, Glassdoor, Jobberman's own apply flow and Fiverr are **never automated**. Their terms forbid it, and the risk to your account is not worth it.

---

## Quick start

### Prerequisites

- **Node.js 20+** (Node 22/24 recommended) and npm.
- **MongoDB** — a local server or a MongoDB Atlas connection string. The URL is required even though dev can fall back to a local store (see [Local dev store](#local-dev-store)).
- **Redis 6.2+** — required by the BullMQ workers (ingestion, matching, generation, sending). The API and dashboard still start without it, but nothing will be processed.
- Optional:
  - **Google Chrome or Brave** for the visible apply browser and PDF rendering.
  - **SMTP credentials** for passwordless sign-in emails (without them, dev prints the code in the terminal).
  - **OpenRouter (or Anthropic) API key** for LLM tailoring. Without it, deterministic fallbacks are used.
  - **Telegram bot token** for alerts and reply-by-message.

### 1. Install

```bash
git clone <your-repo-url> J.A.V.I
cd J.A.V.I
npm run setup
```

`npm run setup` installs the root, server and web dependencies and then runs `playwright install chromium`. If the Chromium download is blocked, the app still works with your installed Chrome:

```env
# server/.env
BROWSER_CHANNEL=chrome
```

or install it later with `npm --prefix server run setup:browser`.

### 2. Configure

```bash
cp server/.env.example server/.env
```

Open `server/.env` and set at least:

```env
MONGO_URI=mongodb://127.0.0.1:27017/javi      # or your Atlas URI
JWT_ACCESS_SECRET=<openssl rand -base64 48>
TOKEN_ENC_KEY=<openssl rand -base64 32>
REDIS_URL=redis://localhost:6379
APP_URL=http://localhost:5173
API_URL=http://localhost:4000
```

`JWT_ACCESS_SECRET` must be at least 32 characters. `TOKEN_ENC_KEY` must be 32 random bytes, base64-encoded:

```bash
openssl rand -base64 48   # JWT_ACCESS_SECRET
openssl rand -base64 32   # TOKEN_ENC_KEY
```

The rest are optional; see [Configuration](#configuration).

### 3. Start Redis

If Redis is running as a service, skip this. Otherwise:

```bash
redis-server
# or
docker run -d --name javi-redis -p 6379:6379 redis:7-alpine
```

Check it:

```bash
redis-cli ping   # PONG
```

### 4. Seed demo data (optional)

```bash
npm run seed
```

This creates demo users, jobs, applications, tasks and notifications in your configured database. The seeded candidate accounts are `amaka.okafor@example.com`, `candidate@javi.ai` and others; they are for exploring the UI, not for real applications.

### 5. Run the app

```bash
npm run dev
```

- Dashboard: <http://localhost:5173>
- API: <http://localhost:4000> (`/health` for a liveness check)

The first page is the public landing page. Sign in at <http://localhost:5173/signin>.

### 6. Sign in

Sign-in is **passwordless**: enter your email and J.A.V.I sends a 6-digit code and a magic link.

- With `SMTP_*` configured, the code is emailed.
- With SMTP left blank in development, the code and link are printed in the server terminal. Copy the code from there.

The same form creates a new account if the address is new. Clicking the emailed link alone does not sign you in; you still enter the code.

---

## Configuration

The source of truth is `server/src/config/env.ts`; every variable is validated at boot. `server/.env.example` documents all of them.

### Core

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test` or `production`. |
| `PORT` | `4000` | API port. |
| `APP_URL` | `http://localhost:5173` | Links in emails, alerts and reply pages. |
| `API_URL` | `http://localhost:4000` | Public API URL used in webhooks. |
| `MONGO_URI` (or `MONGODB_URI`) | — (**required**) | MongoDB connection string. |
| `REDIS_URL` | `redis://localhost:6379` | BullMQ connection. |
| `STORAGE_DIR` | `./storage` | CVs, generated PDFs, screenshots, browser profile. |
| `JWT_ACCESS_SECRET` | — (**required**) | Signs short-lived access tokens; 32+ chars. |
| `TOKEN_ENC_KEY` | — (**required**) | Encrypts stored site passwords/Gmail tokens; 32 bytes base64. |
| `ACCESS_TOKEN_TTL_SECONDS` | `600` | Access-token lifetime. |
| `SESSION_IDLE_DAYS` / `SESSION_ABSOLUTE_DAYS` | `30` / `90` | Refresh-session limits. |

### Sign-in and applying

| Variable | Purpose |
|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE` | **Sign-in emails only.** Application emails go through the Gmail API below. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Gmail OAuth for sending applications and (optionally) reading verification codes. |
| `APPLY_BROWSER` | `live` (visible local Chrome/Brave; default in dev) or `headless` (server Chromium; default in production). |
| `LIVE_BROWSER_PATH` | Path to Chrome/Brave; empty auto-detects. |
| `BROWSER_CHANNEL` | Headless/PDF fallback: empty for Playwright's Chromium, or `chrome` / `msedge`. |
| `FORM_DRY_RUN_FIRST` | First N form applications stop before submit (`3`). |
| `WORKERS_IN_API` | `true` in development: run queue workers inside the API, so `npm run dev` is enough. Set `false` when running `dev:worker` separately. Production always runs `start:worker`. |
| `LIVE_WAIT_MINUTES` | How long a live tab waits for your answer (`30`). |
| `GMAIL_READ_CODES` | Read sign-up verification codes from Gmail (adds `gmail.readonly`). |

### LLM and sources

| Variable | Purpose |
|---|---|
| `OPENROUTER_API_KEY` / `LLM_MODEL` | Primary LLM route. Default model `anthropic/claude-opus-5`. |
| `ANTHROPIC_API_KEY` | Optional direct Anthropic fallback. |
| `AUTO_SOURCES` | `false` by default. Jobs come from links/files unless you enable automatic feeds. |
| `RSS_FEEDS`, `REMOTEOK_ENABLED`, `ADZUNA_*` | Source configuration. |
| `INGEST_EVERY_MINUTES` | Background ingest interval (`180`, minimum 30). |
| `MATCH_THRESHOLD` | Minimum match score (`0.35`). |

### Alerts

| Variable | Purpose |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Telegram alerts/questions. Create a bot with @BotFather, then connect it from Profile. |
| `TELEGRAM_POLLING` | `true` for local polling; use a webhook only if you know you need one. |
| `WHATSAPP_PROVIDER` + provider keys | WhatsApp is still supported (`textmebot`, `callmebot`, `twilio`, `cloudapi`). Twilio/Cloud API support text replies. |
| `WHATSAPP_TO` | **Test scripts only.** Real alerts always go to the user's own profile phone. |

### Business Mode

`OSM_NOMINATIM_URL`, `OSM_OVERPASS_URL`, `OSM_COUNTRY_CODES` and `OSM_CONTACT` control OpenStreetMap lead search. `PAGESPEED_API_KEY` adds a mobile speed score to website audits. `ENABLE_TEST_ROUTES` mounts `/api/test/*` in development; never enable it in production.

---

## Local dev store

If MongoDB cannot be reached in development, J.A.V.I logs a warning and switches to a local JSON store at `server/.data/memory.json` for the rest of the process. This keeps the UI usable offline and survives restarts, but:

- it is **not** a replacement for MongoDB in production;
- the API and a separate `dev:worker` process cannot share it;
- Atlas often fails because the current IP is not on the allow-list. Add the IP in Atlas → Network Access, or point `MONGO_URI` at a local MongoDB.

If you see:

```text
MongoDB Atlas is not reachable ... Using the local dev store
```

your real MongoDB data is not being read. Fix the connection before trusting what the dashboard shows.

---

## Scripts

### Root

| Command | What it does |
|---|---|
| `npm run setup` | Install root/server/web deps and Playwright Chromium. |
| `npm run dev` | Run API (`:4000`) and Vite (`:5173`) together. |
| `npm run seed` | Seed demo data into the configured database. |
| `npm run selftest` | Run the 40-endpoint API suite. |
| `npm run typecheck` | Typecheck server and web. |

### Server (`npm --prefix server run …`)

| Command | What it does |
|---|---|
| `dev` | API with nodemon/tsx. |
| `dev:worker` | BullMQ workers separately. Only needed if `WORKERS_IN_API=false`; dev starts workers in the API by default. |
| `build` / `start` | Compile to `dist/` and run it. |
| `test` / `selftest` | 40 API endpoints. |
| `test:auth` | Passwordless auth, sessions, rotation, retries. |
| `test:all-auth` | Every auth endpoint and retired-route checks. |
| `test:profile` | Setup contract, verify gate, field round-trips, CV errors. |
| `test:business` | Business Mode pricing, audit, pitch, lead import. |
| `test:live` | Live browser against a mock job site (needs Chromium/Chrome). |
| `test:form-whatsapp`, `test:tailored-stripe`, `test:openrouter` | Focused integration checks. |

Run tests offline — they use the in-memory store and stub external services:

```bash
npm --prefix server test
npm --prefix server run test:auth
npm --prefix server run test:all-auth
npm --prefix server run test:profile
npm --prefix server run test:business
```

---

## Architecture

```text
Sources ─► ingest worker (normalise, dedupe) ─► match worker (filters, score)
        ─► generate worker (tailored CV/letter, FACT GUARD) ─► review (or auto if eligible)
        ─► deliver (caps, hours, suppression, duplicates)
              ├─ email adapter (Gmail API)
              ├─ form adapter (visible local browser by default)
              └─ assisted adapter (LinkedIn, Upwork, Indeed, …)
        ─► sent | needs_user (task + alert) | failed
```

- `server/src/index.ts` — API, Socket.IO, in-process workers on the local dev store.
- `server/src/worker.ts` — standalone BullMQ workers.
- `server/src/routes/`, `controllers/`, `services/` — HTTP layer and business logic.
- `server/src/services/documents/` — LLM wrapper, CV parser, generators, fact guard, PDF renderer.
- `server/src/sources/`, `matching/` — real job sources, filters and scoring.
- `server/src/adapters/` — email, headless form, live browser, assisted.
- `server/src/lib/` — auth tokens, encryption, SSRF guard, live browser, storage, memory store.
- `web/src/` — React dashboard, profile setup wizard, reply page.

More detail: [docs/BUILD_GUIDE.md](docs/BUILD_GUIDE.md), [docs/BUSINESS_MODE.md](docs/BUSINESS_MODE.md), and the honest gap list in [docs/PIPELINE_AUDIT.md](docs/PIPELINE_AUDIT.md).

---

## Troubleshooting

**`npm run setup` fails at `playwright install chromium`**
The browser download is optional for dev. Set `BROWSER_CHANNEL=chrome` in `server/.env` (Chrome installed) and continue; J.A.V.I falls back to the installed browser for PDFs and headless forms.

**Workers never process anything / `ECONNREFUSED 127.0.0.1:6379`**
Start Redis (`redis-server`, or the Docker command above). Check `redis-cli ping`. In development the API runs the workers itself (`WORKERS_IN_API=true`); if you set it to `false`, run `npm --prefix server run dev:worker` alongside `dev`.

**The dashboard shows an old or empty workspace**
Look for the `MongoDB Atlas is not reachable` warning. Your data is likely in Atlas but this machine cannot connect. Allowlist the IP or use local MongoDB. The fallback store lives in `server/.data/memory.json` and is separate from Atlas.

**No sign-in email**
With `SMTP_*` blank in development the code is printed in the API terminal. If SMTP is configured, check the app password and spam folder. SMTP is only used for sign-in emails.

**Sign-in says the link expired**
Codes and links are single-use and short-lived. Request a new one; resends are rate-limited.

**`Port 5173 is already in use`**
Vite uses `strictPort`. Stop the other process or change `server.port` in `web/vite.config.ts` and `APP_URL` in `server/.env`.

**CV PDF generation fails**
Install Chromium (`npm --prefix server run setup:browser`) or ensure Chrome is installed and `BROWSER_CHANNEL=chrome`. Check the server log for the browser error.

**`Cannot find module '@hugeicons/...'` after pulling**
Run `npm --prefix web install` (the lockfile now includes them). Use one package manager consistently; this repo's setup scripts use npm.

**Sign in works but I see demo people/jobs**
You are on seeded/demo data. `npm run seed` creates it intentionally; production data should use a real MongoDB and real accounts.

---

## Security and privacy

- CVs, screenshots, browser sessions and the local JSON store stay under `server/` (`storage/`, `.data/`) and are gitignored.
- Only extracted CV text, profile fields and untrusted job-page text are sent to the configured LLM.
- Application emails go through your own Gmail account; sign-in emails through your own SMTP.
- Notification bodies contain job title/company and a one-sentence reason, not CV or profile contents.
- Never commit `server/.env`. The example file is the template.
- Site passwords and Gmail tokens are AES-GCM encrypted with `TOKEN_ENC_KEY`; rotating that key invalidates them.

---

## Known limitations

- Auto mode unlocks only after **10 manually approved drafts**; the server enforces this. Auto-send also needs a high score and zero fact-guard warnings.
- Workday-specific widgets are untested; the live browser handles standard ATS forms, iframes and multi-page flows.
- LinkedIn, Upwork, Indeed, Glassdoor, Jobberman and Fiverr are assisted-only by design.
- Gmail reply watching, automatic follow-ups and the reply classifier are not shipped yet. Statuses can be updated manually.
- Business Mode round 1 is complete; sequences/unsubscribe/public audit pages are still on the roadmap.
- Without Redis the UI is browsable but no queue work happens.
- In development, `WORKERS_IN_API=true` (default) runs workers in the API; production needs `npm --prefix server run start:worker` in addition to `start`.
- The web app has no production server in this repo; build it and serve `web/dist` behind your own static server/reverse proxy.
- Seeded demo applications are illustrative and may not match every current schema field.

---

## License

No license file is included in this repository yet. Add one before distributing or accepting contributions.
