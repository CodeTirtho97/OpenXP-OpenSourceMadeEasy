# OSS Quest

A personal open-source contribution finder and progress tracker. Single-user: one GitHub token in `.env`.
See [OSS_QUEST_PLAN.md](OSS_QUEST_PLAN.md) for the full build plan.

## Run locally
1. `cp .env.example .env` and fill in `MONGODB_URI` and `GITHUB_TOKEN`.
2. `npm install && npm --prefix server install && npm --prefix client install`
3. `npm run dev` → client on http://localhost:5173, server on :4000.

## Test
`npm test` (server + client).
