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
| Home page / app routes | — | `pages/Home.tsx`, `App.tsx` |
| Calling the API from the UI | — | `api/*` |
| Styling | — | Tailwind classes in components, `index.css` |
| Build and CI | `.github/workflows/ci.yml` | `vite.config.ts` |

Coming next (see `OPENXP_PLAN.md` §0A for the build order): scoring, GitHub sign-in with
Free/Pro/Admin plans, the fetch pipeline, then the Explore, Dashboard and Tracker screens.
