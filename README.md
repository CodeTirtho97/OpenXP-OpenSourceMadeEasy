# OpenXP

**Open Source. Made Fun.**

An open-source contribution finder and progress tracker: find issues that fit your level, get your PRs
merged, earn XP, level up. Sign in with GitHub; Free / Pro / Admin plans.
See [OPENXP_PLAN.md](OPENXP_PLAN.md) for the full build plan.

## Run locally
1. Create a GitHub OAuth App at https://github.com/settings/developers (homepage `http://localhost:5173`,
   callback `http://localhost:5173/api/auth/callback`).
2. `cp .env.example .env` and fill in every value (comments go on their own line). Your numeric GitHub ID in
   `ADMIN_GITHUB_IDS` makes you Admin.
3. `npm install && npm --prefix server install && npm --prefix client install`
4. `npm run dev` → client on http://localhost:5173, server on :4000.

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
| Sign in with GitHub, sign out | `auth/oauth.ts`, `auth/session.ts` | `pages/Login.tsx`, sign-out in `components/Layout.tsx` |
| Who is signed in, page guards | `auth/middleware.ts` (`requireAuth`, `requireAdmin`) | `hooks/useMe.ts`, `components/RequireAuth.tsx` |
| Your profile, settings, delete account (`/api/me`) | `routes/me.ts`, `models/User.ts` | `pages/Settings.tsx` |
| Plan limits (Free / Pro / Admin) | `config/plans.json`, `plans/plans.ts` | `components/PlanBadge.tsx`, plan card in `pages/Settings.tsx` |
| Daily quotas and usage | `plans/quota.ts`, `models/UsageCounter.ts`, `routes/plan.ts` | `components/UsageMeter.tsx`, `components/UpgradePrompt.tsx` |
| Who is Admin | `ADMIN_GITHUB_IDS` in `.env` | — |
| Granting Pro | `routes/admin.ts` | `pages/Admin.tsx` |
| Security: CSRF, rate limits, encrypted tokens | `auth/middleware.ts`, `auth/rateLimits.ts`, `auth/tokenCrypto.ts` | — |
| Each user's GitHub client | `github/clientFor.ts` | — |
| Dashboard (level, weekly goal, starter path, Next up, Top 3) | `suggest/suggestions.ts`, `routes/suggestions.ts` | `pages/Dashboard.tsx`, `components/SuggestionCard.tsx` |
| Starter repos and their notes | `config/starter-repos.json` | — |
| Claiming/saving issues, claim rules and limits | `tracker/claims.ts`, `routes/claims.ts`, `models/Claim.ts` | Claim/Save buttons in `components/IssueCard.tsx` |
| The Tracker (kanban) | `GET /api/claims` | `pages/Tracker.tsx`, `types/claims.ts` |
| Learning hub content (guides, programs, templates) | `config/learning-resources.json`, `config/programs.json`, `config/templates.json`, `routes/resources.ts` | `pages/Learn.tsx`, `components/CopyButton.tsx` |
| Docs links per repo (CONTRIBUTING, languages, tech) | `resources/docsLinks.ts`, `config/tech-docs.json` | `components/DocsPanel.tsx` (opened from the issue card) |
| PR sync, XP for merges, claim states | `tracker/prSync.ts`, `routes/prs.ts` | `components/PullRequests.tsx` (in the Tracker) |
| Commit claims (rebase/cherry-pick merges) | `tracker/commitClaim.ts` | commit form in `components/PullRequests.tsx` |
| Resume export (Markdown / LaTeX) | `tracker/export.ts` | export buttons in `components/PullRequests.tsx` |
| GSoC meter, heatmap, streaks | `tracker/progress.ts` | `components/ProgressWidgets.tsx` (on the Dashboard) |
| Checking that external links still work | `npm run check-links` (`scripts/check-links.ts`) | — |
| Searching GitHub (the fetch job: repos → issues → health → competition → classify) | `fetch/fetchJob.ts` | — |
| Search caching, quotas, job queue | `fetch/searchService.ts`, `fetch/jobRunner.ts`, `models/FetchCache.ts` | — |
| How GitHub data is mapped (bots, merge rate, reply time, tech, AI policy) | `github/mappers.ts` | — |
| GitHub search/GraphQL query text | `github/queries.ts` | — |
| Fetch tuning (cache times, repos per search, batch sizes) | `config/cache.json` | — |
| Bot list, claim-comment and AI-policy patterns | `config/github.json` | — |
| Search API, results list, live re-check | `routes/search.ts`, `routes/issues.ts` | `api/search.ts` |
| Explore page (search form, progress, results) | — | `pages/Explore.tsx` |
| Which issues a user sees (level gating, filters) | `feed/feedQuery.ts` | `components/FeedFilters.tsx`, `hooks/useViewParams.ts` |
| Sorting, "why this" reasons, effective XP, filter options | `feed/feed.ts`, `suggest/fit.ts` | — |
| The issue card | — | `components/IssueCard.tsx` |
| Recent filters and saved presets | `routes/presets.ts` | `components/SavedFilters.tsx` |
| Repos and issues data | `models/Repo.ts`, `models/Issue.ts` | `types/search.ts` |
| Calling the API, error codes | — | `api/client.ts`, `api/account.ts` |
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

Coming next (see `OPENXP_PLAN.md` §0A for the build order): PR sync (automatic XP), resume export, GSoC meter, then launch.

## Troubleshooting
- **"Database unavailable: Atlas refused the connection…"**: your IP address isn't on the Atlas
  allow-list (home IPs change). Atlas → *Network Access* → *Add IP Address* → *Add current IP address*.
  The server keeps running and reconnects by itself within 15 seconds; no restart needed.
- **"Port 4000/5173 is in use"**: an earlier `npm run dev` is still running. Close that terminal (or end the `node` process).
