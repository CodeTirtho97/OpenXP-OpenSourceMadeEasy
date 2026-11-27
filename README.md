# OpenXP

**Open Source. Made Fun.**

A personal open-source contribution finder and progress tracker: find issues that fit your level,
get your PRs merged, earn XP, level up. Single-user: one GitHub token in `.env`.
See [OPENXP_PLAN.md](OPENXP_PLAN.md) for the full build plan.

## Run locally
1. `cp .env.example .env` and fill in `MONGODB_URI` and `GITHUB_TOKEN` (put comments on their own line, not after the value).
2. `npm install && npm --prefix server install && npm --prefix client install`
3. `npm run dev` → client on http://localhost:5173, server on :4000.

## Test
`npm test` (server + client).

## Code map (what to change where)

Updated after every slice. Backend = `server/src`, frontend = `client/src`.

| I want to change… | Backend | Frontend |
|---|---|---|
| Server startup, env vars | `index.ts`, `env.ts` | — |
| Database connection | `db.ts` | — |
| HTTP routes | `app.ts`, `routes/*` | — |
| GitHub API calls and rate-limit handling | `github/client.ts` | — |
| The exact GitHub search strings | `github/queries.ts` | — |
| The user model and profile (`/api/me`) | `models/User.ts`, `routes/me.ts` | — |
| How an issue gets its level (Easy/Medium/Hard, L1–L7) | `classify/complexity.ts`, `classify/levelMapper.ts` | — |
| The numbers behind levels, points, weights | `config/*.json` (`classifier.json`, `levels.json`, `scoring.json`) | — |
| Which GitHub labels count as "bug", "docs", … | `config/label-dictionary.json`, `classify/labelNormalizer.ts` | — |
| Repo health score | `classify/health.ts` (weights in `classifier.json`) | — |
| Checking the classifier on real issues | `npm run calibrate` (`scripts/calibrate.ts`) | — |
| How many XP a merged PR earns (multipliers, bonuses, caps) | `scoring/points.ts` (numbers in `config/scoring.json`) | — |
| Levels and XP thresholds, task examples | `scoring/levels.ts` (numbers in `config/levels.json`) | — |
| Awarding XP once, updating level | `scoring/award.ts`, `scoring/history.ts`, `models/PullRequest.ts` | — |
| The public scoring API | `routes/points.ts` (`/api/config/levels`, `/api/points/preview`) | `api/scoring.ts` |
| The "How points work" page | — | `pages/HowItWorks.tsx`, `components/LevelsTable.tsx`, `components/PointsCalculator.tsx` |
| Page frame: header, navigation | — | `components/Layout.tsx`, routes in `App.tsx` |
| Easy/Medium/Hard colours | — | `components/TierBadge.tsx` |
| Home page | — | `pages/Home.tsx`, `App.tsx` |
| Calling the API from the UI | — | `api/*` |
| Styling | — | Tailwind classes in components, `index.css` |
| Build and CI | `.github/workflows/ci.yml` | `vite.config.ts` |

Coming next (see `OPENXP_PLAN.md` §0A for the build order): GitHub sign-in with
Free/Pro/Admin plans, the fetch pipeline, then the Explore, Dashboard and Tracker screens.

## Troubleshooting
- **"Database unavailable: Atlas refused the connection…"**: your IP address isn't on the Atlas
  allow-list (home IPs change). Atlas → *Network Access* → *Add IP Address* → *Add current IP address*.
  The server keeps running and reconnects by itself within 15 seconds; no restart needed.
- **"Port 4000/5173 is in use"**: an earlier `npm run dev` is still running. Close that terminal (or end the `node` process).
