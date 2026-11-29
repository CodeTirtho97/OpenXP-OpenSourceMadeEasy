# OpenXP

**Open Source. Made Fun.**

OpenXP helps beginners go from their first pull request to regular open-source contributions. It finds
open, unassigned issues that fit your level, shows how healthy and contested each repo is, and turns merged
pull requests into XP and levels (Rookie → Expert). Sign in with GitHub; Free / Pro / Admin plans.

OpenXP is **read-only toward GitHub**: it never comments, opens PRs, stars or assigns anything for you.

> Screenshots: to be added once the frontend redesign is done.

## Features

- **Explore:** search GitHub by language, stars and topic. Each issue gets a level (L1–L7), a difficulty
  (Easy/Medium/Hard), XP, repo health (activity, maintainer reply time, merge rate, community files) and
  competition (people asking to work on it, open PRs). Filters, 8 sort orders, saved presets.
- **Dashboard:** level and progress, weekly goal, starter path for beginners, "Next up" after a merge,
  Top 3 picks, a contribution heatmap and the GSoC beginner meter.
- **Tracker:** claim or save issues and follow them from first comment to merged PR. PR sync detects your
  merges and awards XP automatically (once, never twice).
- **Wiki** (`/wiki`, formerly Learn): four chapters (understand open source; a Git, GitHub and command-line toolkit; practise and find issues; communicate), resource cards with official site icons, a "write it right" guide to the three key messages with copyable templates, programs (GSoC, GSSoC, C4GT), and a per-repo docs panel.
- **Resume export:** your merged PRs as ready-made resume lines, in Markdown or LaTeX, free for everyone.

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React + Vite] -- /api, cookies --> S[Express server<br/>Node 20]
  S -- Mongoose --> M[(MongoDB Atlas)]
  S -- each user's OAuth token --> G[GitHub REST + GraphQL]
  S -. serves client/dist in production .-> B
```

- **One Node service** serves the API and the built React app (one URL, no CORS).
- **Shared cache:** repos and issues fetched for one user are reused by everyone for 6 hours; changing
  filters never calls GitHub.
- **Per-user data:** claims, PRs, XP, settings and daily usage are always scoped to the signed-in user.
- **Fetch jobs** run inside the server process (at most 3 at once), show early results after ~20 s and
  finish in about a minute. Interrupted jobs are marked failed on restart.
- **Config, not code:** every tunable number lives in `server/src/config/*.json` and is validated at startup.

## How scoring works

Only **merged** PRs earn XP. A PR is worth its task's base points (by level and difficulty) × a repo-size
multiplier (×0.5 under 100★, ×1.5 from 5,000★), halved for tasks below your level, plus bonuses (first PR in a
new organisation, second merged PR in the same repo). Caps stop farming: docs-only PRs stop scoring above
Level 2, easy tasks are capped per repo, and the practice repo scores once. The level and points of a task are
locked when you claim it. See `/how-it-works` in the app (with a calculator) and `OPENXP_PLAN.md` §10.

## Run locally

1. Create a GitHub OAuth App at https://github.com/settings/developers
   (homepage `http://localhost:5173`, callback `http://localhost:5173/api/auth/callback`).
2. `cp .env.example .env` and fill in every value (comments go on their own line). Generate the two secrets with
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. Your numeric GitHub ID in
   `ADMIN_GITHUB_IDS` makes you Admin.
3. `npm run install:all`
4. `npm run dev` → app on http://localhost:5173 (API on :4000, proxied by Vite).

## Test

- `npm test` runs everything (server: Vitest + Supertest + an in-memory MongoDB + a fake GitHub (MSW);
  client: Vitest + React Testing Library). CI runs tests and builds on every push.
- Manual checks (not in CI): `npm --prefix server run check-links` (every external link in the config) and
  `npm --prefix server run calibrate` (the classifier on ~200 real issues; needs `GITHUB_TOKEN`).

## Deploy

OpenXP is one Node service plus MongoDB Atlas. Any Node host works; [Render](https://render.com) is the
easiest because `render.yaml` describes the service.

1. **Atlas:** use your cluster (or create a separate one for production). In *Network Access*, allow your
   host's outbound IPs, or `0.0.0.0/0` if the host has no fixed IPs (then only the strong DB password protects
   it). Create a database user just for OpenXP.
2. **GitHub OAuth App for production** (a second app; don't reuse the dev one): homepage
   `https://<your-domain>`, callback `https://<your-domain>/api/auth/callback`.
3. **Create the service:** on Render, *New → Blueprint* and pick this repo (it reads `render.yaml`). On other
   hosts: build command `npm run ci:all && npm run build`, start command `npm start`, health check `/api/health`,
   Node 20.12 or newer.
4. **Environment variables** (production values, never the dev ones):

   | Variable | Value |
   |---|---|
   | `NODE_ENV` | `production` (turns on Secure cookies, `trust proxy`, security headers, request logs) |
   | `MONGODB_URI` | the Atlas connection string |
   | `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY` | new random values (losing the encryption key signs everyone out) |
   | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | from the production OAuth app |
   | `GITHUB_CALLBACK_URL` | `https://<your-domain>/api/auth/callback` |
   | `APP_ORIGIN` | `https://<your-domain>` (exactly, no trailing slash) |
   | `ADMIN_GITHUB_IDS` | your numeric GitHub ID |

5. **Check:** open `https://<your-domain>/api/health` (`"db":"up"`), sign in with your account (you should be
   Admin), then with a second GitHub account (Free).

**Hosting notes:** fetch jobs run inside the server, so prefer a plan that doesn't sleep (a sleeping instance
also makes the first request slow). Run one instance: per-user locks and the job queue are in-process
(see `OPENXP_PLAN.md` §15 for scaling past one instance).

### Production checklist

- [ ] Production OAuth app and all env vars set; `NODE_ENV=production`
- [ ] `/api/health` returns `"db":"up"`; an uptime monitor (e.g. UptimeRobot) pings it every 5 minutes
- [ ] Backups scheduled (below), because the Atlas free tier has none
- [ ] Sign-in tested as Admin and as a second Free account; account deletion tested on the second account
- [ ] `/privacy` and `/terms` reviewed (contact details added if you have them)

## Operations

- **Logs:** in production every API request is one JSON line (`method`, `path`, `status`, `ms`, `user`, `id`),
  never query strings or tokens. Every response has an `X-Request-Id`; errors return it too, so a user can quote it.
- **Health:** `GET /api/health` → `{ ok, db, version, uptimeSeconds }`.
- **Database size:** logged at startup against the 512 MB free tier, with a warning above 80%. Old unclaimed
  issues are deleted after 45 days (`staleIssueDays` in `cache.json`); daily usage counters expire on their own.
- **Backups:** `MONGODB_URI=... scripts/backup.sh` writes a compressed `mongodump` archive (needs the
  [MongoDB Database Tools](https://www.mongodb.com/try/download/database-tools)). Run it daily from a cron job or a
  scheduled CI workflow, or upgrade Atlas to a tier with automated backups. Restore with
  `mongorestore --uri "$MONGODB_URI" --gzip --archive=<file>`.
- **Granting Pro:** Admin page (`/admin`); there is no billing yet.
- **Control center:** the Admin page (`/admin`) shows the health of each system, today's numbers, a daily log
  (one summary per UTC day, written just after midnight, kept a year), and errors, downtime and restarts (kept 90 days).
  It's read-only and checks only when opened or refreshed. Behind it: a 5-minute heartbeat (one tiny write); downtime
  is found at the next start from the gap since the last heartbeat; at most 30 errors are stored per hour.

## Code map (what to change where)

Backend = `server/src`, frontend = `client/src`.

| I want to change… | Backend | Frontend |
|---|---|---|
| **App frame** | | |
| Server startup, env vars | `index.ts`, `env.ts`, `appConfig.ts` | — |
| Database connection, size report | `db.ts`, `dbStats.ts` | — |
| HTTP routes, middleware order, errors | `app.ts`, `routes/*` | — |
| Request logs and request ids | `middleware/requestLog.ts` | — |
| Page frame: header, navigation, footer, error page | — | `components/layout/Layout.tsx`, `components/layout/AccountMenu.tsx`, `components/layout/Footer.tsx`, `components/errors/ErrorBoundary.tsx`, routes in `App.tsx` |
| Calling the API, error codes | — | `api/client.ts`, `api/*` |
| Styling: colours, fonts, animations (both themes) | — | design tokens and keyframes in `index.css` |
| Shared UI pieces (buttons, cards, badges, progress bars, toggles) | — | `components/ui/*` |
| Theme (dark / light / match system) and "Calmer animations" | — | `hooks/useTheme.ts`, `hooks/useCalm.ts`, `components/ui/ThemeToggle.tsx`, start-up script in `index.html`, `.calm` rules in `index.css` |
| Home (landing) page sections | — | `pages/Home.tsx`, `components/home/*` |
| **Accounts and plans** | | |
| Sign in with GitHub, sign out | `auth/oauth.ts`, `auth/session.ts` | `pages/Login.tsx`, sign-out in `components/layout/Layout.tsx` |
| Who is signed in, page guards | `auth/middleware.ts` | `hooks/useMe.ts`, `components/auth/RequireAuth.tsx` |
| Profile, settings, onboarding, delete account, data export, signing out other devices | `routes/me.ts` (`/export`, `/sessions`), `auth/session.ts`, `models/User.ts` | `pages/Settings.tsx`, `components/settings/*` (one file per section; `autosave.tsx`, `HelpTip.tsx`), `components/dashboard/Welcome.tsx` |
| Plan limits (Free / Pro / Admin), who is Admin | `config/plans.json`, `plans/plans.ts`, `ADMIN_GITHUB_IDS` | `components/plans/PlanBadge.tsx` |
| Daily quotas and usage | `plans/quota.ts`, `models/UsageCounter.ts`, `routes/plan.ts` | `components/plans/UsageMeter.tsx`, `components/plans/UpgradePrompt.tsx` |
| Granting Pro | `routes/admin.ts` | `pages/Admin.tsx`, `components/admin/Players.tsx` |
| Admin control center: system checks, today so far, daily log, incidents | `monitor/checks.ts`, `monitor/control.ts`, `monitor/daily.ts`, `routes/admin.ts` (`GET /api/admin/control`) | `pages/Admin.tsx`, `components/admin/*` |
| Admin Save vault: database usage, clearing the search cache, stored repos and issues (tracked ones kept) or the incident log | `monitor/storage.ts`, `routes/admin.ts` (`GET /api/admin/storage`, `POST /api/admin/storage/clear`) | `components/admin/SaveVault.tsx` |
| Recording errors, downtime and restarts; the heartbeat | `monitor/events.ts`, `monitor/heartbeat.ts`, `models/SystemEvent.ts`, `models/SystemState.ts`, `models/DailyReport.ts` | — |
| Security: CSRF, rate limits, encrypted tokens | `auth/middleware.ts`, `auth/rateLimits.ts`, `auth/tokenCrypto.ts` | — |
| Privacy and terms text | — | `pages/Legal.tsx` |
| **GitHub data** | | |
| GitHub API calls, rate limits, per-user clients | `github/client.ts`, `github/clientFor.ts` | — |
| Search/GraphQL query text | `github/queries.ts` | — |
| Mapping GitHub data (bots, merge rate, reply time, tech, AI policy) | `github/mappers.ts` | — |
| The fetch job (repos → issues → health → competition → classify) | `fetch/fetchJob.ts` | — |
| Search caching, quotas, job queue | `fetch/searchService.ts`, `fetch/jobRunner.ts`, `models/FetchCache.ts` | — |
| Fetch tuning, bot list, patterns | `config/cache.json`, `config/github.json` | — |
| **Classification and scoring** | | |
| Level and difficulty of an issue | `classify/*`, `config/classifier.json`, `config/label-dictionary.json` | — |
| Repo health | `classify/health.ts` | — |
| XP for a merged PR, levels | `scoring/points.ts`, `scoring/levels.ts`, `config/scoring.json`, `config/levels.json` | — |
| Awarding XP once, re-scoring | `scoring/award.ts`, `scoring/history.ts` | — |
| "How points work" page (game-loop ring, short version, "how do we know you did it" (award flow), price tag (base XP), power-ups and penalties ("what changes the number"), level path, field guides in a two-column modal (`components/ui/GuideModal.tsx`): how issues are rated, rulebook, XP engine) | `routes/points.ts` (`/config/levels`, `/points/preview`, `/classify/preview`) | `pages/HowItWorks.tsx`, `components/scoring/*` |
| Plans page (Free vs Pro, "Request Pro" email form), plans teaser on Home | `routes/points.ts` (`publicPlans`), `config/plans.json`, `PRO_REQUEST_EMAIL` in `.env` | `pages/Plans.tsx`, `components/plans/*`, `components/home/PlansTeaser.tsx`, `components/plans/UpgradePrompt.tsx` |
| **Features** | | |
| Explore: search, filters, sorting, cards | `routes/search.ts`, `routes/issues.ts`, `feed/*`, `suggest/fit.ts` | `pages/Explore.tsx`, `components/explore/FeedFilters.tsx`, `components/explore/IssueCard.tsx`, `hooks/useViewParams.ts` |
| Saved and recent filters | `routes/presets.ts` | `components/explore/SavedFilters.tsx` |
| Dashboard suggestions, starter path | `suggest/suggestions.ts`, `config/starter-repos.json` | `pages/Dashboard.tsx`, `components/dashboard/SuggestionCard.tsx` |
| How well an issue fits a player (languages, plus optional frameworks/tools and kinds of work) | `suggest/fit.ts`, `suggest/interests.ts` | `components/settings/StackSection.tsx` |
| Language and tool logos (Devicon, MIT, stored locally) | — | `public/tech/*.svg`, `components/settings/TechLogo.tsx` |
| Claims and the Tracker | `tracker/claims.ts`, `routes/claims.ts` | `pages/Tracker.tsx` |
| PR sync, commit claims, resume export (self-merged PRs and commits in your own repos score 0) | `tracker/prSync.ts`, `tracker/commitClaim.ts`, `tracker/export.ts`, `routes/prs.ts` | `pages/Tracker.tsx`, `components/tracker/TrophyShelf.tsx`, `components/dashboard/RecentMerges.tsx`, `api/prs.ts` |
| GSoC meter, heatmap, streaks | `tracker/progress.ts` | `components/dashboard/ProgressWidgets.tsx` |
| Wiki (resources with `blurb`/`kind`), docs panel | `routes/resources.ts`, `resources/docsLinks.ts`, `config/{learning-resources,programs,templates,tech-docs}.json` | `pages/Wiki.tsx`, `components/wiki/*`, `components/DocsPanel.tsx` |
| **Build and deploy** | `.github/workflows/ci.yml`, `render.yaml`, `scripts/backup.sh` | `vite.config.ts` |

## Troubleshooting

- **"Database unavailable: Atlas refused the connection…"**: your IP address isn't on the Atlas allow-list
  (home IPs change). Atlas → *Network Access* → *Add current IP address*. The server reconnects by itself.
- **"Port 4000/5173 is in use"**: an earlier `npm run dev` is still running. Close it (or end the `node` process).
- **Sign-in loops back to the login page in production:** check `NODE_ENV=production` (needed for Secure cookies
  behind the host's proxy) and that `APP_ORIGIN` and `GITHUB_CALLBACK_URL` match your domain exactly.
- **Everything returns 403 "Cross-site request blocked":** `APP_ORIGIN` doesn't match the address in the browser.

## License

MIT
