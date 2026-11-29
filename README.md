<div align="center">

# OpenXP

**Open Source. Made Fun.**

A guided path from your first pull request to regular open-source contributions.

[![CI](https://github.com/CodeTirtho97/OpenXP-OpenSourceMadeEasy/actions/workflows/ci.yml/badge.svg)](https://github.com/CodeTirtho97/OpenXP-OpenSourceMadeEasy/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520.19-339933?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)

<img src="docs/screenshots/hero.gif" alt="OpenXP in action" width="900" />

</div>

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Screenshots](#screenshots)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Available Scripts](#available-scripts)
- [Testing](#testing)
- [Scoring Model](#scoring-model)
- [Plans](#plans)
- [Deployment](#deployment)
- [Operations](#operations)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

OpenXP helps newcomers find open, unassigned GitHub issues that match their skill level, judge whether a
repository is healthy and actively maintained, and track their work through to a merged pull request. Every
merged contribution earns experience points (XP), moving the contributor through seven levels, from
**Rookie** to **Expert**.

Users sign in with GitHub. OpenXP is **strictly read-only toward GitHub**: it never comments, opens pull
requests, stars repositories or assigns issues on a user's behalf.

---

## Features

| Area | What it does |
|---|---|
| **Explore** | Searches GitHub by language, stars and topic. Every issue is rated with a level (L1–L7), a difficulty (Easy / Medium / Hard) and an XP value, alongside repository health (activity, maintainer response time, merge rate, community files) and competition (contributors asking for the issue, open PRs). Includes filters, eight sort orders and saved presets. |
| **Dashboard** | Current level and progress, weekly goal, a starter path for beginners, a "Next up" suggestion after each merge, top picks, a contribution heatmap and a GSoC readiness meter. |
| **Tracker** | Claim or save issues and follow them from first comment to merged PR. PR sync detects merges and awards XP automatically, exactly once. |
| **Wiki** | Four chapters covering open-source fundamentals; a Git, GitHub and command-line toolkit; practice and issue discovery; and communication. Includes copyable message templates, contribution programs (GSoC, GSSoC, C4GT) and a per-repository documentation panel. |
| **Resume export** | Turns merged PRs into ready-made resume lines in Markdown or LaTeX, free on every plan. |
| **Admin control center** | System health checks, daily metrics, a year-long daily log, incident history, storage management and plan management. |
| **Accessibility & theming** | Dark, light and system themes, plus a "calmer animations" mode. |

---

## Screenshots


### Explore: find issues that match your level

<img src="docs/screenshots/explore.png" alt="Explore page with rated issues and repository health" width="900" />

### Dashboard: track your progress

<img src="docs/screenshots/dashboard.png" alt="Dashboard with level progress and suggestions" width="900" />

### Tracker: from claim to merged PR

<img src="docs/screenshots/tracker.png" alt="Tracker with claimed issues and merged pull requests" width="900" />

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, React Router 7, TanStack Query 5, Tailwind CSS 4, Vite 8, Lucide icons |
| **Backend** | Node.js, Express 5, Mongoose 9, Octokit (GitHub REST + GraphQL), Zod |
| **Database** | MongoDB (Atlas in production) with `connect-mongo` session storage |
| **Security** | GitHub OAuth, Helmet, CSRF origin checks, `express-rate-limit`, encrypted OAuth tokens at rest |
| **Testing** | Vitest, Supertest, React Testing Library, MSW, `mongodb-memory-server` |
| **Tooling** | TypeScript, oxlint, GitHub Actions, Render Blueprint |

---

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React + Vite] -- /api, cookies --> S[Express server<br/>Node.js]
  S -- Mongoose --> M[(MongoDB Atlas)]
  S -- per-user OAuth token --> G[GitHub REST + GraphQL]
  S -. serves client/dist in production .-> B
```

- **Single service.** One Node process serves both the API and the built React app, so there is one origin and no CORS.
- **Shared cache.** Repositories and issues fetched for one user are reused by everyone for six hours; changing filters never calls GitHub.
- **Per-user isolation.** Claims, PRs, XP, settings and daily usage are always scoped to the signed-in user.
- **In-process fetch jobs.** Up to three run concurrently, surface early results after about 20 seconds and complete in roughly a minute. Jobs interrupted by a restart are marked as failed.
- **Configuration over code.** Every tunable value lives in `server/src/config/*.json` and is validated at startup.

---

## Project Structure

```text
.
├── client/                      # React single-page application (Vite)
│   ├── public/                  # Static assets: favicon, resource logos, tech logos
│   └── src/
│       ├── api/                 # Typed API client and endpoint wrappers
│       ├── components/          # UI grouped by feature
│       │   ├── admin/           #   Control center, daily log, players, save vault
│       │   ├── auth/            #   Route guards
│       │   ├── dashboard/       #   Welcome, suggestions, progress widgets
│       │   ├── errors/          #   Error boundary
│       │   ├── explore/         #   Filters, issue cards, saved filters
│       │   ├── home/            #   Landing page sections
│       │   ├── layout/          #   Header, navigation, account menu, footer
│       │   ├── plans/           #   Plan badge, usage meter, upgrade prompts
│       │   ├── scoring/         #   "How points work" sections
│       │   ├── settings/        #   One component per settings section
│       │   ├── tracker/         #   Trophy shelf and tracker widgets
│       │   ├── ui/              #   Shared primitives (buttons, cards, badges, modals)
│       │   └── wiki/            #   Wiki chapters and resource cards
│       ├── hooks/               # useMe, useTheme, useCalm, useViewParams, ...
│       ├── pages/               # One file per route
│       ├── types/               # Shared TypeScript types
│       ├── utils/               # Helpers
│       ├── App.tsx              # Route table
│       └── index.css            # Design tokens, themes and animations
│
├── server/                      # Express API (TypeScript, ES modules)
│   ├── scripts/                 # Manual tools: classifier calibration, link checker
│   ├── src/
│   │   ├── auth/                # OAuth, sessions, CSRF, rate limits, token encryption
│   │   ├── classify/            # Issue level, difficulty and repository health
│   │   ├── config/              # Tunable JSON configuration (validated at startup)
│   │   ├── feed/                # Feed querying, filtering and sorting
│   │   ├── fetch/               # Fetch job pipeline, search cache, job queue
│   │   ├── github/              # GitHub clients, queries and data mappers
│   │   ├── middleware/          # Request logging and request IDs
│   │   ├── models/              # Mongoose models
│   │   ├── monitor/             # Health checks, heartbeat, incidents, daily reports
│   │   ├── plans/               # Plan limits and daily quotas
│   │   ├── resources/           # Wiki resources and documentation links
│   │   ├── routes/              # HTTP route handlers
│   │   ├── scoring/             # XP calculation, levels, awarding
│   │   ├── suggest/             # Suggestions and contributor–issue fit
│   │   ├── tracker/             # Claims, PR sync, progress, resume export
│   │   ├── app.ts               # Express app and middleware order
│   │   ├── env.ts               # Environment validation
│   │   └── index.ts             # Server entry point
│   └── test/                    # Vitest suites and fixtures (fake GitHub, seed data)
│
├── scripts/                     # Repository scripts: database backup, dev port wait
├── .github/workflows/ci.yml     # Lint, test and build on every push and pull request
├── render.yaml                  # Render Blueprint for one-click deployment
├── .env.example                 # Environment variable template
└── package.json                 # Root scripts orchestrating client and server
```

<details>
<summary><strong>Where to make common changes</strong></summary>

<br />

Backend paths are relative to `server/src`; frontend paths are relative to `client/src`.

| To change… | Backend | Frontend |
|---|---|---|
| Server startup and environment | `index.ts`, `env.ts`, `appConfig.ts` | — |
| Database connection and size report | `db.ts`, `dbStats.ts` | — |
| Routes, middleware order, error handling | `app.ts`, `routes/*` | — |
| Page frame, navigation, error page | — | `components/layout/*`, `components/errors/ErrorBoundary.tsx`, `App.tsx` |
| Design tokens, themes, animations | — | `index.css`, `hooks/useTheme.ts`, `hooks/useCalm.ts` |
| Sign-in and sessions | `auth/oauth.ts`, `auth/session.ts`, `auth/middleware.ts` | `pages/Login.tsx`, `hooks/useMe.ts`, `components/auth/RequireAuth.tsx` |
| Profile, settings, data export, account deletion | `routes/me.ts`, `models/User.ts` | `pages/Settings.tsx`, `components/settings/*` |
| Plan limits and quotas | `config/plans.json`, `plans/*`, `routes/plan.ts` | `components/plans/*`, `pages/Plans.tsx` |
| Admin control center and storage | `monitor/*`, `routes/admin.ts` | `pages/Admin.tsx`, `components/admin/*` |
| GitHub API access and mapping | `github/*` | — |
| Fetch pipeline and caching | `fetch/*`, `config/cache.json`, `config/github.json` | — |
| Issue classification | `classify/*`, `config/classifier.json`, `config/label-dictionary.json` | — |
| XP and levels | `scoring/*`, `config/scoring.json`, `config/levels.json` | `pages/HowItWorks.tsx`, `components/scoring/*` |
| Explore feed and saved filters | `routes/search.ts`, `routes/issues.ts`, `routes/presets.ts`, `feed/*` | `pages/Explore.tsx`, `components/explore/*` |
| Suggestions and starter path | `suggest/*`, `config/starter-repos.json` | `pages/Dashboard.tsx`, `components/dashboard/*` |
| Claims, PR sync, resume export | `tracker/*`, `routes/claims.ts`, `routes/prs.ts` | `pages/Tracker.tsx`, `components/tracker/*` |
| Wiki content | `routes/resources.ts`, `resources/*`, `config/{learning-resources,programs,templates,tech-docs}.json` | `pages/Wiki.tsx`, `components/wiki/*` |
| Privacy policy and terms | — | `pages/Legal.tsx` |

</details>

---

## Getting Started

### Prerequisites

- **Node.js** 20.19 or newer (22 recommended)
- **MongoDB**: a [MongoDB Atlas](https://www.mongodb.com/atlas) cluster or a local `mongod`
- A **GitHub OAuth App**

### 1. Clone the repository

```bash
git clone https://github.com/CodeTirtho97/OpenXP-OpenSourceMadeEasy.git
cd OpenXP-OpenSourceMadeEasy
```

### 2. Create a GitHub OAuth App

Create one at [github.com/settings/developers](https://github.com/settings/developers) with:

| Field | Value |
|---|---|
| Homepage URL | `http://localhost:5173` |
| Authorization callback URL | `http://localhost:5173/api/auth/callback` |

### 3. Configure the environment

```bash
cp .env.example .env
```

Fill in every value (see [Configuration](#configuration)). Generate each secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

### 4. Install and run

```bash
npm run install:all
npm run dev
```

The app runs at **http://localhost:5173**; the API runs on port 4000 and is proxied by Vite.

---

## Configuration

All variables are documented in [`.env.example`](.env.example).

| Variable | Required | Description |
|---|:---:|---|
| `NODE_ENV` | ✓ | `development` locally; `production` enables Secure cookies, `trust proxy`, security headers and request logs |
| `PORT` | | API port (default `4000`) |
| `MONGODB_URI` | ✓ | MongoDB connection string |
| `SESSION_SECRET` | ✓ | 32+ random characters used to sign session cookies |
| `TOKEN_ENCRYPTION_KEY` | ✓ | 32 random bytes (base64) used to encrypt stored GitHub tokens; changing it signs everyone out |
| `GITHUB_CLIENT_ID` | ✓ | OAuth App client ID |
| `GITHUB_CLIENT_SECRET` | ✓ | OAuth App client secret |
| `GITHUB_CALLBACK_URL` | ✓ | OAuth callback URL; must match the OAuth App exactly |
| `APP_ORIGIN` | ✓ | Public origin of the app, used for CSRF checks (no trailing slash) |
| `ADMIN_GITHUB_IDS` | ✓ | Comma-separated numeric GitHub user IDs granted Admin access |
| `PRO_REQUEST_EMAIL` | | Address shown on the Plans page for Pro requests |
| `GITHUB_TOKEN` | | Read-only personal access token, needed only for `npm run calibrate` |

Application behaviour, including cache lifetimes, classifier rules, XP tables, levels and plan limits, is
tuned through the JSON files in [`server/src/config`](server/src/config).

---

## Available Scripts

Run from the repository root:

| Command | Description |
|---|---|
| `npm run install:all` | Install root, server and client dependencies |
| `npm run dev` | Start the API and the Vite dev server together |
| `npm run build` | Build the server and the client for production |
| `npm start` | Start the production server (serves the built client) |
| `npm test` | Run the server and client test suites |
| `npm run ci:all` | Clean install of all dependencies (used in CI and deployment) |
| `npm --prefix client run lint` | Lint the client with oxlint |
| `npm --prefix server run check-links` | Verify every external link in the configuration |
| `npm --prefix server run calibrate` | Evaluate the classifier against ~200 real issues (requires `GITHUB_TOKEN`) |

---

## Testing

```bash
npm test
```

- **Server:** Vitest and Supertest against an in-memory MongoDB, with GitHub mocked through MSW.
- **Client:** Vitest and React Testing Library.
- **CI:** GitHub Actions lints, tests and builds both packages on every push and pull request.

---

## Scoring Model

Only **merged** pull requests earn XP.

```text
XP = base points (level × difficulty) × repository-size multiplier × below-level adjustment + bonuses
```

| Rule | Detail |
|---|---|
| Base points | Set per level and difficulty in [`levels.json`](server/src/config/levels.json) |
| Repository size | ×0.5 under 100 stars, ×1.5 from 5,000 stars |
| Below your level | Points are halved for tasks below your current level |
| Bonuses | First PR in a new organisation; second merged PR in the same repository |
| Anti-farming caps | Docs-only PRs stop scoring above Level 2; easy tasks are capped per repository; the practice repository scores once; self-merged PRs score zero |
| Locking | A task's level and points are locked when you claim it |

**Levels:** Rookie → Explorer → Fixer → Builder → Specialist → Architect → Expert

An interactive calculator is available on the in-app **How Points Work** page (`/how-it-works`).

---

## Plans

| Limit | Free | Pro | Admin |
|---|:---:|:---:|:---:|
| Fresh searches per day | 10 | 100 | Unlimited |
| Languages per search | 2 | 10 | Unlimited |
| Active claims | 5 | Unlimited | Unlimited |
| Saved filter presets | — | 20 | Unlimited |
| PR syncs per day | 3 | 50 | Unlimited |
| Resume export (Markdown, LaTeX) | ✓ | ✓ | ✓ |

Limits are defined in [`plans.json`](server/src/config/plans.json). Pro is granted by an Admin from the
control center; there is no billing yet.

---

## Deployment

OpenXP deploys as a single Node.js service backed by MongoDB Atlas. Any Node host works;
[Render](https://render.com) is the simplest, because [`render.yaml`](render.yaml) describes the service.

1. **Database.** Create an Atlas cluster and a dedicated database user. Under *Network Access*, allow the
   host's outbound IPs, or `0.0.0.0/0` if the host has no fixed IPs (the database password is then the only
   protection, so make it strong).
2. **OAuth App.** Create a separate production OAuth App with homepage `https://<your-domain>` and callback
   `https://<your-domain>/api/auth/callback`.
3. **Service.** On Render, choose *New → Blueprint* and select this repository. On other hosts use:

   | Setting | Value |
   |---|---|
   | Build command | `npm run ci:all && npm run build` |
   | Start command | `npm start` |
   | Health check | `/api/health` |
   | Node.js | 20.19 or newer |

4. **Environment.** Set every variable from [Configuration](#configuration) with production values:
   `NODE_ENV=production`, new secrets and the production OAuth credentials.
5. **Verify.** `GET https://<your-domain>/api/health` should return `"db":"up"`. Sign in with your Admin
   account, then with a second GitHub account to confirm the Free plan.

> [!IMPORTANT]
> Fetch jobs, per-user locks and the job queue run in-process. Run **a single instance** on a plan that does
> not sleep.

### Production checklist

- [ ] Production OAuth App configured and all environment variables set, with `NODE_ENV=production`
- [ ] `/api/health` returns `"db":"up"` and an uptime monitor checks it every 5 minutes
- [ ] Daily backups scheduled (the Atlas free tier has none)
- [ ] Sign-in verified as Admin and as a Free user; account deletion verified on the Free account
- [ ] `/privacy` and `/terms` reviewed and contact details added

---

## Operations

| Concern | Details |
|---|---|
| **Logging** | In production, each API request is logged as one JSON line (`method`, `path`, `status`, `ms`, `user`, `id`). Query strings and tokens are never logged. Every response carries an `X-Request-Id`, which error responses include so users can quote it. |
| **Health** | `GET /api/health` returns `{ ok, db, version, uptimeSeconds }`. |
| **Database size** | Reported at startup against the 512 MB free tier, with a warning above 80%. Unclaimed issues older than 45 days are removed (`staleIssueDays` in `cache.json`); usage counters expire automatically. |
| **Backups** | `MONGODB_URI=... scripts/backup.sh` writes a compressed `mongodump` archive (requires the [MongoDB Database Tools](https://www.mongodb.com/try/download/database-tools)). Schedule it daily. Restore with `mongorestore --uri "$MONGODB_URI" --gzip --archive=<file>`. |
| **Control center** | The Admin page (`/admin`) shows system health, today's metrics, a daily log (one summary per UTC day, kept for a year) and errors, downtime and restarts (kept for 90 days). It is read-only and only checks when opened or refreshed. A 5-minute heartbeat detects downtime, and at most 30 errors are stored per hour. |

---

## Troubleshooting

| Symptom | Resolution |
|---|---|
| *"Database unavailable: Atlas refused the connection"* | Your IP isn't on the Atlas allow-list. Go to Atlas → *Network Access* → *Add current IP address*. The server reconnects automatically. |
| *"Port 4000/5173 is in use"* | A previous `npm run dev` is still running. Stop it or end the `node` process. |
| Sign-in redirects back to the login page in production | Make sure `NODE_ENV=production`, and that `APP_ORIGIN` and `GITHUB_CALLBACK_URL` match your domain exactly. |
| Every request returns 403 *"Cross-site request blocked"* | `APP_ORIGIN` doesn't match the address in the browser. |

---

## Contributing

Contributions are welcome.

1. Fork the repository and create a feature branch.
2. Make your changes, adding tests where appropriate.
3. Make sure `npm test` and `npm --prefix client run lint` pass.
4. Open a pull request that describes the change and why it is needed.

---

## License

Released under the [MIT License](LICENSE).
