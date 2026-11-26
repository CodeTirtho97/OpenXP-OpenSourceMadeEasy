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
