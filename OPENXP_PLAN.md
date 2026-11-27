# OpenXP — Build Plan for Claude Code (Node + React + MongoDB, TypeScript)

> **OpenXP** — *Open Source. Made Fun.*

> A contribution finder + game-style progress tracker for open-source beginners.
> Find issues that fit your level → claim → get merged → earn points → level up.
>
> Name: OpenXP. Tagline: "Open Source. Made Fun."

---

## 0. How to use this file (instructions for Claude Code)

1. **Work in the Build order (§0A), one slice at a time.** Don't start a slice until the previous
   slice's acceptance criteria pass.
2. After each task: run the tests, tick the checkbox here (`- [x]`), and commit using
   Conventional Commits (`feat:`, `fix:`, `test:`, `chore:`, `docs:`). (The folder must be a git
   repo first — see task 0.0.)
3. **Keep it simple.** No Docker, no monorepo tooling, no queues, no microservices, no extra
   frameworks. Two folders (`server/`, `client/`), plain npm. If something seems necessary but
   isn't listed, stop and ask the user.
4. **Ask before adding a dependency** that isn't in §2 (§7A lists the approved auth/security ones).
5. **Never commit secrets.** `.env` is gitignored; ship `.env.example`.
6. **The app is read-only toward GitHub.** Never post comments, open PRs, assign issues, or star.
   OAuth scope: `read:user` only. Never request write scopes.
7. Phases 2, 3 and A (crypto, plans, quotas) are **test-first**: write the listed test cases, then the code.
8. All tunable numbers (weights, thresholds, points, cache times) live in JSON files under
   `server/src/config/` (including plan limits in `plans.json`). Never hardcode them.
9. GitHub's APIs change. Before writing the GitHub client, read the current docs
   (`https://docs.github.com/en/rest/search/search`, `https://docs.github.com/en/graphql`,
   `https://github.com/octokit/octokit.js`) and keep all query strings in **one** file
   (`server/src/github/queries.ts`).
10. TypeScript `strict: true` everywhere. No `any` unless commented why.
11. **Per-user data is always scoped by the session user** (`req.user._id`), never by an id taken from
    the request. Every new per-user route gets an isolation test (user A cannot touch user B's data).
12. **Enforce plan limits on the server** with the `plans/` helpers, never only in the UI.
13. **Never log or return secrets** (tokens, `tokenEnc`, session ids, OAuth codes).
14. **Build in slices** (§0A): backend and screens together. After each slice update the README
    *Code map* and tell the user where each part lives.

---

## 0A. Build order (this overrides the numeric order of sections)

Section numbers below are stable references; **execute in this order**. Each row is a **slice**:
backend and the matching screens are built together, so you can see and try something real after
every step. "BE/FE" is the rough share of effort.

| # | Slice | BE / FE | You can see / try when it's done | Spec |
|---|---|---|---|---|
| 1 | Phase 0 setup ✅ | 60 / 40 | `npm run dev`, health status page | §7 |
| 2 | GitHub client + queries ✅ | 100 / 0 | tests only | §8.2 |
| 3 | **Classifier** ✅ | 100 / 0 | tests + calibration report in the terminal | §9 |
| 4 | **Scoring + "How points work" page** ✅ | 70 / 30 | `/how-it-works`: levels table (from config) and a points calculator | §10 |
| 5 | **Accounts, plans, quotas** ✅ | 55 / 45 | Sign in with GitHub, header with avatar/plan/usage, Settings, Admin page | §7A |
| 6 | **Fetch pipeline + Explore v1** ✅ | 65 / 35 | Search bar, status banner, plain list of fetched issues | §8.3–8.4 |
| 7 | **Feed, filters, issue cards** ✅ | 40 / 60 | Full `/explore` with level gating, filters, sorts, IssueCard | §11.1–11.4, 11.6 |
| 8 | **Dashboard + suggestions** ✅ | 40 / 60 | Level/progress bar, Top 3, Next up, starter path | §11.5, 11.6 |
| 9 | **Claims + Tracker** ✅ | 50 / 50 | Claim button, kanban tracker | §13.1 |
| 10 | **Learn / Programs / Docs panel** ✅ | 40 / 60 | `/learn`, DocsPanel drawer, templates | §12 |
| 11 | **PR sync, points, resume export, GSoC, heatmap** ✅ | 60 / 40 | Real merged PRs earn points; exports; widgets | §13.2–13.5 |
| 12 | **Launch readiness** ✅ (deploy itself pending: after the frontend redesign) | 50 / 50 | Privacy/Terms, delete account, monitoring, deploy | §13.6–13.7 |

Rough effort: 4–5 weeks of focused work. Order matters for two reasons: the classifier and scoring
are pure logic with no dependencies (safest to build and test first), and **fetching needs a
signed-in user's token**, so Accounts (slice 5) comes before the fetch pipeline (slice 6).

**Slice rules**
- Finish a slice completely (tests green, UI usable) before starting the next.
- After each slice, update the **Code map** in `README.md` ("to change X, edit file Y — backend /
  frontend") and tell the user, in a short list, where each part lives.
- **State today:** slices 1–2 are done. They were built single-user (`GITHUB_TOKEN` in `.env`,
  `bootstrapUser`, optional `APP_PASSWORD`); slice 5 replaces that with OAuth and removes
  `bootstrapUser` and `basicAuth`. Nothing in slices 3–4 depends on identity.

---

## 1. Goal and success criteria

**Goal:** help an absolute beginner go from first PR → regular contributor in established repos,
with a points system that only rewards **merged** PRs.

**Product scope:** OpenXP is a **multi-user web app** meant to be deployed publicly.

- **Sign-in:** everyone signs in with **GitHub (OAuth)**. No passwords, and users never paste API
  keys. The OAuth token is the user's "API key": it gives **each user their own GitHub rate limit**.
- **Read-only, always:** the app requests no write scopes and never writes to GitHub.
- **Shared vs per-user data:** public repo/issue data and classifications are **shared and cached
  for everyone**; progress (claims, PRs, points, level, goals, settings) is **per user**.
- **Tiers:** **Free / Pro / Admin** via a plan system (§6.11 `plans.json`, §7A). The owner's GitHub
  ID is listed in `ADMIN_GITHUB_IDS` and gets unlimited access. Pro is granted manually by an admin
  until there is demand; **payments are out of scope for the MVP**, but the plan system is built so
  billing can be added later by only setting `plan` / `planExpiresAt`.
- **Design rule:** every per-user query is scoped by the signed-in user's id taken from the
  session, never from the request body or URL.

**MVP is done when:**
- [ ] I can sign in with GitHub, and everything I see (claims, points, level) is mine alone.
- [ ] My plan (Free / Pro / Admin) and today's usage are visible, and limits are enforced on the
      **server**. My own GitHub ID is Admin with unlimited access.
- [ ] I can search (language + min stars) and see issues matching **my current level**, each with
      a level + Easy/Medium/Hard badge, points, repo stars, health and competition info.
- [ ] Changing view filters/sort is instant and does **not** call GitHub.
- [ ] I can claim an issue and track it through a pipeline.
- [ ] When my PR is merged, points are added automatically and my level updates.
- [ ] Each repo shows its CONTRIBUTING link and official docs for its languages/frameworks.
- [ ] There's a learning hub and a programs page.
- [ ] I can delete my account and all my data; privacy and terms pages exist.
- [ ] It's deployed as **one** Node service + MongoDB Atlas, with a README and screenshots.

### Feature map (where each feature is specified)

| Feature | Sections |
|---|---|
| GitHub sign-in (OAuth), sessions, encrypted tokens | §7A (A.1–A.10) |
| Plans (Free / Pro / Admin), quotas, admin tools | §6.11, §7A (A.11–A.13, A.17) |
| Account deletion, privacy pages, launch readiness | §7A (A.14), §13.7 |
| Build order, slices, README Code map | §0A |
| On-demand fetch + cache (fetch filters vs view filters) | §8.3, §6.10 |
| Repo health score | §8.3 (1.12), §9.4 |
| Difficulty badge (Easy/Medium/Hard) + level per issue | §9.1–9.3, §6.3, §6.4 |
| Points (merged PRs only), multipliers, bonuses, anti-farming | §10.3, §6.2 |
| Levels Rookie → Expert, locked next-level tasks | §6.1, §10.1, §11.1 |
| Feed showing only your level | §11.1 |
| Filters + sort | §11.2, §11.3 |
| Suggestions (fit score, Top 3, Next up, starter path) | §11.4, §11.5, §6.9 |
| Issue card (stars, forks, health, competition, why-this) | §11.6 |
| Official docs per language/framework/DB | §6.5, §6.6, §12.1 |
| Learning hub + templates + programs | §6.7, §6.8, §12.2–12.3 |
| **Contribution tracker pipeline** (Watching → Commented → Assigned → PR open → Changes requested → Merged/Closed) | §5 (`Claim.state`), §13.1, §13.2, `/tracker` in §11.6 |
| **Auto-sync PRs via the user's GitHub token** | §13.2 (on login + sync button, plan-limited) |
| **Streak heatmap + weekly goal** | §13.5, `/dashboard` + `/settings` in §11.6, `User.weeklyGoal` in §5 |
| CV export (resume bullets, LaTeX/Markdown) | §13.3 |
| GSoC beginner meter | §13.4 |

---

## 2. Tech stack (the complete list)

| Area | Choice |
|---|---|
| Language | TypeScript (strict) everywhere |
| Server | Node.js LTS, Express, `tsx` (dev runner), `tsc` (build) |
| DB | MongoDB (Atlas free tier, or local `mongod`), Mongoose |
| GitHub | `octokit` package (REST + GraphQL, with built-in retry + throttling plugins) |
| Auth | GitHub OAuth (hand-written flow), `express-session` + `connect-mongo`, AES-256-GCM for stored tokens (Node `crypto`) |
| Security | `helmet`, `express-rate-limit`, origin-check CSRF guard |
| Plans | `plans.json` + `plans/` helpers (Free / Pro / Admin), per-day `UsageCounter` quotas |
| Validation | `zod` (request bodies/queries + env vars) |
| Client | React + Vite + TypeScript, React Router, TanStack Query, Tailwind CSS |
| Tests | Vitest (server + client), Supertest (API), `mongodb-memory-server` (DB), MSW (mock GitHub), React Testing Library |
| Dev convenience | `concurrently` (root `npm run dev` starts both) |
| CI | GitHub Actions: `npm ci && npm test && npm run build` in `server/` and `client/` |

**Not used (on purpose):** Docker (optional at deploy time), Next.js, Redux, GraphQL server, Passport,
payments/billing (until there is demand), Playwright (optional later), any external job queue (jobs run
in-process with a concurrency cap; see §15).

---

## 3. Repo layout

```
openxp/
├── package.json            # root: "dev" script only (concurrently)
├── .env.example
├── .github/workflows/ci.yml
├── README.md               # includes the Code map
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts        # starts server
│       ├── app.ts          # express app (exported for Supertest)
│       ├── env.ts          # zod-validated env
│       ├── db.ts           # mongoose connect
│       ├── models/         # User, Repo, Issue, FetchCache, Claim, PullRequest, UsageCounter
│       ├── auth/           # oauth.ts, session.ts, requireAuth.ts, csrf.ts, tokenCrypto.ts
│       ├── plans/          # plans.ts (effectivePlan, limitsFor), quota.ts (UsageCounter)
│       ├── github/         # client.ts, queries.ts, mappers.ts
│       ├── fetch/          # searchService.ts, fetchJob.ts, searchKey.ts
│       ├── classify/       # labelNormalizer.ts, complexity.ts, levelMapper.ts, health.ts
│       ├── scoring/        # points.ts, levels.ts
│       ├── suggest/        # fit.ts, suggestions.ts
│       ├── tracker/        # claims.ts, prSync.ts, gsocMeter.ts, export.ts
│       ├── resources/      # docsLinks.ts, resources.ts
│       ├── routes/         # express routers
│       └── config/         # all JSON configs (§6)
│   └── test/               # mirrors src/
└── client/
    ├── package.json
    ├── vite.config.ts      # proxy /api → http://localhost:4000
    └── src/{pages,components,api,hooks,types}   # pages: Login, Dashboard, Explore, Tracker, Learn,
                                                #        Settings, Admin, HowItWorks, Privacy, Terms
```

**Dev:** `npm run dev` at the root runs `server` (`tsx watch src/index.ts` on :4000) and `client`
(Vite on :5173). Vite proxies `/api` to the server, so cookies are same-origin and **no CORS
setup is needed**.

**Prod:** `client` builds to `client/dist`; Express serves it as static files plus a catch-all
for React Router. One service, one URL.

---

## 4. Environment variables (`.env.example`)

```
PORT=4000
# Atlas connection string, or mongodb://127.0.0.1:27017/openxp for a local mongod
MONGODB_URI=
# 64+ random characters; signs session cookies
SESSION_SECRET=
# 32 random bytes, base64: AES-256-GCM key for stored GitHub tokens. Losing it signs everyone out.
TOKEN_ENCRYPTION_KEY=
# GitHub OAuth App (create one for dev and a separate one for production)
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
# Dev: http://localhost:5173/api/auth/callback   Prod: https://<your-domain>/api/auth/callback
GITHUB_CALLBACK_URL=
# Public origin of the app (CSRF origin checks and redirects)
APP_ORIGIN=http://localhost:5173
# Comma-separated numeric GitHub user IDs with unlimited Admin access (yours)
ADMIN_GITHUB_IDS=
```
Generate secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
Validate with zod in `env.ts`; crash at startup with a clear message if anything's missing or malformed
(e.g. the encryption key must decode to exactly 32 bytes).

---

## 5. Data model (Mongoose)

**Design rule:** issues store a **snapshot of the repo fields used for filtering/sorting**
(stars, health, language…), so the feed is a single `Issue.find()` with no `$lookup`.
When repo stats refresh, `Issue.updateMany({ repoId }, { $set: { repo: snapshot } })`.

```ts
// User
{
  githubId: number (unique), login: string, avatarUrl: string,
  tokenEnc: string,                       // AES-256-GCM (§7A A.3); never returned by any API
  tokenInvalid: boolean (default false),  // set when GitHub says the token was revoked
  plan: 'free' | 'pro' (default 'free'), planExpiresAt?: Date,   // 'admin' is derived from ADMIN_GITHUB_IDS
  preferredLangs: string[], weeklyGoal: number (default 1),
  presets: { name: string, query: string }[],   // server-saved filter presets (limit: plan.maxSavedPresets)
  totalPoints: number (default 0), level: number (default 1),
  gsocCache?: { count: number, fetchedAt: Date },
  lastPrSyncAt?: Date, lastLoginAt?: Date, createdAt, updatedAt
}

// Repo
{
  nodeId: string (unique), fullName: string (unique), owner: string, description?: string,
  stars: number, forks: number, contributorsCount?: number, license?: string,
  primaryLanguage?: string, languages: { name: string, bytes: number }[],
  topics: string[], detectedTech: string[],
  pushedAt: Date, isArchived: boolean,
  hasContributing: boolean, hasCoc: boolean, hasCi: boolean, contributingUrl?: string,
  aiPolicy: 'NONE' | 'MENTIONED' | 'UNKNOWN',
  mergeRate?: number, medianReplyHours?: number, health: number,
  isPractice: boolean, statsRefreshedAt?: Date
}

// Issue
{
  nodeId: string (unique), repoId: ObjectId, number: number, title: string, body: string, url: string,
  rawLabels: string[], labels: string[],          // labels = canonical
  commentsCount: number, claimComments: number, linkedPrAttempts: number, isAssigned: boolean,
  createdAtGh: Date,
  complexity: number, level: number, tier: 'EASY' | 'MEDIUM' | 'HARD',
  difficultySource: 'AUTO' | 'MAINTAINER', isDocsOnly: boolean, basePoints: number,
  lastCheckedAt: Date,
  repo: {                                          // snapshot for filtering/sorting
    fullName, stars, forks, license, primaryLanguage, topLanguages: string[], detectedTech,
    pushedAt, health, mergeRate, medianReplyHours, hasContributing, aiPolicy, isPractice, owner
  }
}

// FetchCache
{
  searchKey: string (unique), status: 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED',
  fetchedAt?: Date, repoIds: ObjectId[], error?: string
}

// Claim
{
  userId, issueId,
  state: 'WATCHING' | 'COMMENTED' | 'ASSIGNED' | 'PR_OPEN' | 'CHANGES_REQUESTED' | 'MERGED' | 'CLOSED',
  locked: { level, tier, basePoints, userLevel },   // copied at claim time, never changes
  issueRef: { title, url, repoFullName, number },   // snapshot so the tracker survives issue cleanup (§13.7)
  createdAt, updatedAt
}  // unique index: { userId, issueId }

// PullRequest
{
  userId, repoFullName, number, url, title,
  state: 'OPEN' | 'CLOSED' | 'MERGED', mergedAt?: Date,
  claimId?: ObjectId, verified: boolean (default true), isDocsOnly: boolean,
  filesChanged?: number, additions?: number, deletions?: number,
  pointsAwarded: number (default 0), awardedAt?: Date,   // awardedAt set once, even when points = 0
  pointsBreakdown?: { base, multiplier, belowLevel, belowLevelFactor, bonuses: {name, points}[], capsApplied: string[] },
  repoOwner: string,                          // lower-cased owner of repoFullName (first-in-org check)
  scoring?: { level, tier, userLevel, isPractice },   // what was locked when it was scored (history rules read this)
  resumeBullet?: string, unclassified?: boolean
}  // unique index: { userId: 1, repoFullName: 1, number: 1 }

// UsageCounter  (one doc per user per UTC day)
{
  userId, day: 'YYYY-MM-DD',
  counters: { freshFetches: number, prSyncs: number, gsocRefreshes: number },
  expireAt: Date                                   // TTL index: day + 3 days
}  // unique index: { userId: 1, day: 1 }
```

**Indexes:**
- `Issue`: `{ repoId: 1 }`, `{ level: 1, tier: 1 }`, `{ 'repo.stars': -1 }`, `{ createdAtGh: -1 }`
- `Claim`: `{ userId: 1, state: 1 }`
- `PullRequest`: `{ userId: 1, mergedAt: -1 }`
- `User`: `{ githubId: 1 }` unique
- `UsageCounter`: `{ userId: 1, day: 1 }` unique, TTL on `expireAt`

---

## 6. Config files (`server/src/config/`)

Load each JSON once at startup and validate it with a zod schema (bad config = crash with a
clear error).

### 6.1 `levels.json`
```json
{
  "levels": [
    { "level": 1, "name": "Rookie",     "minPoints": 0,    "points": { "EASY": 10,  "MEDIUM": 20,  "HARD": 40 } },
    { "level": 2, "name": "Explorer",   "minPoints": 100,  "points": { "EASY": 20,  "MEDIUM": 40,  "HARD": 70 } },
    { "level": 3, "name": "Fixer",      "minPoints": 300,  "points": { "EASY": 50,  "MEDIUM": 80,  "HARD": 120 } },
    { "level": 4, "name": "Builder",    "minPoints": 700,  "points": { "EASY": 100, "MEDIUM": 150, "HARD": 220 } },
    { "level": 5, "name": "Specialist", "minPoints": 1500, "points": { "EASY": 150, "MEDIUM": 250, "HARD": 350 } },
    { "level": 6, "name": "Core",       "minPoints": 3000, "points": { "EASY": 300, "MEDIUM": 450, "HARD": 650 } },
    { "level": 7, "name": "Expert",     "minPoints": 6000, "points": { "EASY": 500, "MEDIUM": 700, "HARD": 1000 } }
  ],
  "taskExamples": {
    "1": { "EASY": "PR to a practice repo", "MEDIUM": "Fix a typo/broken link in a real active repo", "HARD": "Add a missing example or README section" },
    "2": { "EASY": "Fix/add a docstring or code comment", "MEDIUM": "Add a unit test for an untested function", "HARD": "Fix a failing/flaky test, or reproduce a bug with clear steps + fix" },
    "3": { "EASY": "One-file bug fix labelled good first issue", "MEDIUM": "Bug fix across 2-3 files with tests", "HARD": "Fix an unlabelled user-reported bug" },
    "4": { "EASY": "Small option/flag/config addition", "MEDIUM": "Small feature with tests and docs", "HARD": "Refactor or performance fix with before/after numbers" },
    "5": { "EASY": "Bug fix in a 5k+ star repo", "MEDIUM": "Feature in a large, well-known repo", "HARD": "Fix in a core module" },
    "6": { "EASY": "Propose in an issue, get approval, implement", "MEDIUM": "Cross-module feature", "HARD": "Security/concurrency/performance fix in a core path" },
    "7": { "EASY": "Triage and review for maintainers", "MEDIUM": "Lead a feature end-to-end", "HARD": "Mentorship-program-level project" }
  }
}
```

### 6.2 `scoring.json`
```json
{
  "repoMultipliers": [
    { "maxStarsExclusive": 100,  "multiplier": 0.5 },
    { "maxStarsExclusive": 5000, "multiplier": 1.0 },
    { "maxStarsExclusive": null, "multiplier": 1.5 }
  ],
  "belowLevelFactor": 0.5,
  "docsOnlyMaxUserLevel": 2,
  "maxEasyPerRepoPerLevel": 3,
  "practiceRepoPoints": 10,
  "practiceRepoMaxScored": 1,
  "bonusFirstPrInNewOrg": 25,
  "bonusRepeatRepoFactor": 1.0
}
```

### 6.3 `classifier.json`
```json
{
  "weights": { "labels": 0.40, "text": 0.30, "discussion": 0.15, "repoSize": 0.15 },
  "labelValues": {
    "typo": 0, "docs": 5, "beginner": 10, "good-first-issue": 15, "tests": 30,
    "help-wanted": 40, "bug": 45, "enhancement": 65, "refactor": 70,
    "performance": 80, "security": 90, "breaking": 95
  },
  "noLabelDefault": 50,
  "hardKeywords": ["race condition", "concurrency", "deadlock", "memory leak", "thread safe",
                   "api design", "breaking change", "migration", "architecture", "backward compat"],
  "maintainerOverrides": {
    "difficulty-easy": "EASY", "difficulty-medium": "MEDIUM", "difficulty-hard": "HARD",
    "size-xs": "EASY", "size-s": "EASY", "size-m": "MEDIUM", "size-l": "HARD", "size-xl": "HARD"
  }
}
```

The real `classifier.json` also holds the inline numbers of the §9.2 formulas (`text`, `discussion`,
`repoSize` blocks), the §9.4 health weights (`health`), and `slotRange` (§9.3/§9.5), because plan rule 8
forbids hardcoding them. See the file for the full shape.

### 6.4 `label-dictionary.json` (raw label → canonical)
Normalise first: lowercase; replace `_ : / space` with `-`; collapse repeated `-`; trim `-`.
Try exact matches first, then regex patterns in order.
```json
{
  "exact": {
    "good-first-issue": "good-first-issue", "good-first-issues": "good-first-issue",
    "first-timers-only": "good-first-issue", "first-timers": "good-first-issue",
    "beginner": "beginner", "beginner-friendly": "beginner", "starter": "beginner",
    "level-starter": "beginner", "easy": "beginner", "e-easy": "beginner", "easy-fix": "beginner",
    "help-wanted": "help-wanted", "contributions-welcome": "help-wanted", "up-for-grabs": "help-wanted",
    "documentation": "docs", "docs": "docs", "doc": "docs", "readme": "docs",
    "typo": "typo",
    "bug": "bug", "type-bug": "bug", "kind-bug": "bug", "c-bug": "bug",
    "enhancement": "enhancement", "feature": "enhancement", "feature-request": "enhancement",
    "type-feature": "enhancement", "kind-feature": "enhancement",
    "test": "tests", "tests": "tests", "testing": "tests", "area-tests": "tests",
    "refactor": "refactor", "refactoring": "refactor", "tech-debt": "refactor",
    "performance": "performance", "perf": "performance",
    "security": "security",
    "breaking": "breaking", "breaking-change": "breaking",
    "needs-design": "needs-design", "needs-discussion": "needs-design", "rfc": "needs-design",
    "difficulty-easy": "difficulty-easy", "difficulty-medium": "difficulty-medium",
    "difficulty-hard": "difficulty-hard",
    "size-xs": "size-xs", "size-s": "size-s", "size-m": "size-m", "size-l": "size-l", "size-xl": "size-xl"
  },
  "patterns": [
    { "regex": "^(e-|difficulty-|level-)?(easy|low)$", "canonical": "difficulty-easy" },
    { "regex": "^(e-|difficulty-|level-)?(medium|moderate)$", "canonical": "difficulty-medium" },
    { "regex": "^(e-|difficulty-|level-)?(hard|high|expert)$", "canonical": "difficulty-hard" },
    { "regex": "good.?first", "canonical": "good-first-issue" },
    { "regex": "doc", "canonical": "docs" }
  ]
}
```

### 6.5 `tech-docs.json` (language / framework / DB → official docs)
```json
{
  "JavaScript": { "docs": "https://developer.mozilla.org/en-US/docs/Web/JavaScript", "testing": ["https://jestjs.io/docs/getting-started", "https://vitest.dev/guide/"] },
  "TypeScript": { "docs": "https://www.typescriptlang.org/docs/" },
  "Python":     { "docs": "https://docs.python.org/3/", "testing": ["https://docs.pytest.org/"] },
  "Java":       { "docs": "https://dev.java/learn/", "reference": "https://docs.oracle.com/en/java/", "testing": ["https://junit.org/"] },
  "Kotlin":     { "docs": "https://kotlinlang.org/docs/home.html" },
  "Go":         { "docs": "https://go.dev/doc/" },
  "Rust":       { "docs": "https://doc.rust-lang.org/book/" },
  "C#":         { "docs": "https://learn.microsoft.com/dotnet/csharp/" },
  "C":          { "docs": "https://en.cppreference.com/w/c", "note": "Community reference; ISO standard is paid" },
  "C++":        { "docs": "https://en.cppreference.com/w/cpp", "note": "Community reference; ISO standard is paid" },
  "PHP":        { "docs": "https://www.php.net/manual/en/" },
  "Ruby":       { "docs": "https://www.ruby-lang.org/en/documentation/" },
  "HTML":       { "docs": "https://developer.mozilla.org/en-US/docs/Web/HTML" },
  "CSS":        { "docs": "https://developer.mozilla.org/en-US/docs/Web/CSS" },
  "Shell":      { "docs": "https://www.gnu.org/software/bash/manual/" },
  "Dockerfile": { "docs": "https://docs.docker.com/" },

  "postgresql": { "docs": "https://www.postgresql.org/docs/" },
  "mysql":      { "docs": "https://dev.mysql.com/doc/" },
  "sqlite":     { "docs": "https://www.sqlite.org/docs.html" },
  "mongodb":    { "docs": "https://www.mongodb.com/docs/" },
  "redis":      { "docs": "https://redis.io/docs/" },

  "react":      { "docs": "https://react.dev/" },
  "nextjs":     { "docs": "https://nextjs.org/docs" },
  "node":       { "docs": "https://nodejs.org/docs/latest/api/" },
  "express":    { "docs": "https://expressjs.com/" },
  "spring":     { "docs": "https://docs.spring.io/" },
  "django":     { "docs": "https://docs.djangoproject.com/" },
  "fastapi":    { "docs": "https://fastapi.tiangolo.com/" },
  "flask":      { "docs": "https://flask.palletsprojects.com/" },
  "kubernetes": { "docs": "https://kubernetes.io/docs/" },
  "github-actions": { "docs": "https://docs.github.com/actions" }
}
```

### 6.6 `tech-detection.json` (dependency file → detected tech)
Substring match on the file text.
```json
{
  "package.json": { "\"react\"": "react", "\"next\"": "nextjs", "\"express\"": "express", "\"mongoose\"": "mongodb",
                    "\"mongodb\"": "mongodb", "\"pg\"": "postgresql", "\"mysql2\"": "mysql", "\"redis\"": "redis", "\"ioredis\"": "redis" },
  "pom.xml":      { "spring-boot": "spring", "spring-data-mongodb": "mongodb", "postgresql": "postgresql",
                    "mysql-connector": "mysql", "spring-data-redis": "redis" },
  "requirements.txt": { "django": "django", "fastapi": "fastapi", "flask": "flask", "pymongo": "mongodb",
                        "psycopg": "postgresql", "redis": "redis" },
  "topics":       { "kubernetes": "kubernetes", "docker": "Dockerfile", "react": "react", "spring-boot": "spring",
                    "nodejs": "node", "mongodb": "mongodb" }
}
```
Also: `.github/workflows` exists → `github-actions`; `package.json` exists → `node`.

### 6.7 `learning-resources.json`
```json
[
  { "title": "How to Contribute to Open Source", "url": "https://opensource.guide/how-to-contribute/", "tag": "start-here" },
  { "title": "GitHub Docs: Contributing to a project", "url": "https://docs.github.com/en/get-started/exploring-projects-on-github/contributing-to-a-project", "tag": "github" },
  { "title": "GitHub Docs: About pull requests", "url": "https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/about-pull-requests", "tag": "github" },
  { "title": "GitHub Skills (interactive courses)", "url": "https://skills.github.com/", "tag": "github" },
  { "title": "Learn Git Branching", "url": "https://learngitbranching.js.org/", "tag": "git" },
  { "title": "Oh Shit, Git!?!", "url": "https://ohshitgit.com/", "tag": "git" },
  { "title": "Pro Git book", "url": "https://git-scm.com/book/en/v2", "tag": "git" },
  { "title": "How to Write a Git Commit Message", "url": "https://cbea.ms/git-commit/", "tag": "etiquette" },
  { "title": "Conventional Commits", "url": "https://www.conventionalcommits.org/", "tag": "etiquette" },
  { "title": "Semantic Versioning", "url": "https://semver.org/", "tag": "etiquette" },
  { "title": "Choose a License", "url": "https://choosealicense.com/", "tag": "etiquette" },
  { "title": "freeCodeCamp: How to contribute to open source (resource list)", "url": "https://github.com/freeCodeCamp/how-to-contribute-to-open-source", "tag": "start-here" },
  { "title": "First Contributions (practice repo)", "url": "https://github.com/firstcontributions/first-contributions", "tag": "practice" }
]
```

### 6.8 `programs.json`
```json
[
  { "name": "GirlScript Summer of Code (GSSoC)", "url": "https://gssoc.girlscript.org/",
    "who": "Free, open to everyone", "window": "Applications ~March; contribution period ~May–Aug (verify yearly)",
    "notes": "Points for merged PRs + leaderboard. Good for Levels 1–2." },
  { "name": "C4GT Dedicated Mentoring Program", "url": "https://codeforgovtech.in/",
    "who": "Students and working professionals", "window": "Verify on site",
    "notes": "India-focused digital public goods projects with a mentor." },
  { "name": "Google Summer of Code", "url": "https://summerofcode.withgoogle.com/",
    "who": "Students OR open-source beginners, 18+", "window": "Contributor applications ~mid/late March (verify yearly)",
    "notes": "Watch the GSoC beginner meter before piling up PRs." }
]
```

### 6.9 `starter-repos.json`
```json
[
  { "fullName": "firstcontributions/first-contributions", "practice": true },
  { "fullName": "mdn/content", "practice": false },
  { "fullName": "freeCodeCamp/freeCodeCamp", "practice": false }
]
```
Seed on startup (upsert) with `isPractice` set. The health score decides whether they're shown.

### 6.10 `cache.json`
```json
{
  "issueTtlHours": 6, "repoStatsTtlDays": 7, "minResultsBeforeWidening": 15, "recheckCooldownMinutes": 5,
  "runningTimeoutMinutes": 15,
  "searchQueryMaxChars": 240,
  "graphqlRepoBatchSize": 5,
  "maxConcurrentFetchJobs": 3
}
```
`runningTimeoutMinutes`: a `PENDING`/`RUNNING` FetchCache older than this is treated as dead (§8.3).
`searchQueryMaxChars`: GitHub search rejects queries over ~256 chars; leave headroom.
`maxConcurrentFetchJobs`: global cap on fetch jobs running at once in this process (§8.3).

### 6.11 `plans.json`
```json
{
  "plans": {
    "free": {
      "freshFetchesPerDay": 10,
      "maxLanguagesPerSearch": 2,
      "maxActiveClaims": 5,
      "maxSavedPresets": 0,
      "prSyncsPerDay": 3,
      "gsocRefreshesPerDay": 1,
      "resumeFormats": ["md"],
      "apiRequestsPerMinute": 60
    },
    "pro": {
      "freshFetchesPerDay": 100,
      "maxLanguagesPerSearch": 10,
      "maxActiveClaims": null,
      "maxSavedPresets": 20,
      "prSyncsPerDay": 50,
      "gsocRefreshesPerDay": 20,
      "resumeFormats": ["md", "tex"],
      "apiRequestsPerMinute": 180
    },
    "admin": {
      "freshFetchesPerDay": null,
      "maxLanguagesPerSearch": null,
      "maxActiveClaims": null,
      "maxSavedPresets": null,
      "prSyncsPerDay": null,
      "gsocRefreshesPerDay": null,
      "resumeFormats": ["md", "tex"],
      "apiRequestsPerMinute": 600
    }
  }
}
```
- `null` means unlimited. Validate with zod; every plan must define every key.
- **What costs a "fresh fetch":** only a search job that actually calls GitHub. Reading cached
  results, changing view filters, claiming and tracking are always free. If a search is already
  fresh in the shared cache, or another user's job for the same key is already running, you join
  it and pay nothing.
- The stored `User.plan` is only `free` or `pro`. `admin` is derived from `ADMIN_GITHUB_IDS`.
- Free users can still browse stale shared results when they're out of fetches (§8.3 hook).


---

## 7. Phase 0 — Setup

- [x] **0.0** `git init`, first commit with this plan file, create the GitHub remote (optional).
- [x] **0.1** Root `package.json` with `"dev": "concurrently -n server,client \"npm --prefix server run dev\" \"npm --prefix client run dev\""`.
- [x] **0.2 Server:** `npm init`; add express, mongoose, octokit, 
      zod; dev deps typescript, tsx, vitest, supertest, mongodb-memory-server, msw, @types/*.
      Scripts: `dev` = `tsx watch src/index.ts`, `build` = `tsc`, `start` = `node dist/index.js`,
      `test` = `vitest run`.
- [x] **0.3 Client:** `npm create vite@latest client -- --template react-ts`; add react-router,
      @tanstack/react-query, tailwindcss. Configure the Vite proxy `/api → http://localhost:4000`.
- [x] **0.4** `env.ts` (zod), `db.ts` (Mongoose connect), `GET /api/health` → `{ ok: true, db: "up" }`.
- [x] **0.5** In production, Express serves `client/dist` + a catch-all `index.html` for non-`/api`
      routes.
- [x] **0.6** CI workflow; `.env.example`; `.gitignore` (`node_modules`, `dist`, `.env`); MIT LICENSE;
      README skeleton.

**Acceptance:** `npm run dev` starts both; the browser shows the client; `/api/health` is ok;
CI is green.

---

## 7A. Phase A — Accounts, plans, quotas (slice 5)

New dependencies approved for this phase: `express-session`, `connect-mongo`, `express-rate-limit`,
`helmet`. (Passport is still not used: the OAuth flow is written by hand.)

### Sign-in (GitHub OAuth, no Passport)
- [x] **A.1** (dev app done; **production app still to do at deploy**, §13.6) Register two GitHub **OAuth Apps** (Settings → Developer settings → OAuth Apps): one for
      dev (callback `http://localhost:5173/api/auth/callback`) and one for production. Document the
      steps in the README. No scopes are requested beyond identity (`read:user`); the app reads
      public data with the user's token and never needs write access.
- [x] **A.2** Update `env.ts` + `.env.example` (§4): remove `GITHUB_TOKEN` and `APP_PASSWORD`; add
      `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`,
      `GITHUB_CALLBACK_URL`, `APP_ORIGIN`, `ADMIN_GITHUB_IDS` (comma list → `number[]`). Validate key
      lengths (the encryption key must decode to exactly 32 bytes). Remove `bootstrapUser` and
      `basicAuth`.
- [x] **A.3** `auth/tokenCrypto.ts`: AES-256-GCM, random 12-byte IV per write, output
      `v1:<iv>:<tag>:<ciphertext>` (base64). The `v1` prefix allows key rotation later.
      Tests: round trip; tampered ciphertext is rejected; wrong key is rejected; two encryptions of
      the same token differ.
- [x] **A.4** Sessions: `express-session` + `connect-mongo`; cookie `httpOnly`, `sameSite: 'lax'`,
      `secure` in production, rolling 30-day expiry. In production `app.set('trust proxy', 1)`
      **before** the session middleware (hosts terminate TLS at a proxy; without this `secure`
      cookies are never set). Test with `X-Forwarded-Proto: https` expecting `Secure`.
- [x] **A.5** `GET /api/auth/login` → random `state` saved in the session → redirect to
      `https://github.com/login/oauth/authorize?client_id=…&redirect_uri=…&scope=read:user&state=…`.
- [x] **A.6** `GET /api/auth/callback` → verify `state` → `POST https://github.com/login/oauth/access_token`
      (`Accept: application/json`) → `GET /user` → upsert `User` by `githubId` with the **encrypted**
      token, `lastLoginAt`, `tokenInvalid: false` → **regenerate the session** (prevents session
      fixation) → set `session.userId` → redirect to `/dashboard`. The existing dev user is kept
      because the upsert key is `githubId`. On any failure redirect to `/login?error=…` with a
      friendly code (never leak details).
- [x] **A.7** `POST /api/auth/logout` (destroys the session). `GET /api/me` returns the user plus the
      effective plan and limits (A.11). `requireAuth` middleware sets `req.user` (a fresh DB read
      each request) and returns `401 { code: 'UNAUTHENTICATED' }`; it is applied to every `/api`
      route except `/api/health`, `/api/auth/*`, `/api/config/*` and `/api/points/preview` (public, read-only/pure).
- [x] **A.8** **Revoked/expired tokens:** if GitHub answers 401 for a user's token, set
      `tokenInvalid: true`, destroy the session, and return `401 { code: 'TOKEN_REVOKED' }`; the
      client sends the user back to `/login` with a message.

### Security baseline
- [x] **A.9** CSRF: all `POST/PATCH/PUT/DELETE` must carry an `Origin` (or `Referer`) equal to
      `APP_ORIGIN`, else `403`. (Cookies are `sameSite: 'lax'` as a second layer.)
      `helmet` in production (CSP allowing only self + the avatar host), global
      `express-rate-limit` keyed by user id (IP if signed out) using `apiRequestsPerMinute` from the
      plan, and a stricter limit on `/api/auth/*`. Rate-limit responses: `429 { code: 'RATE_LIMITED' }`.
- [x] **A.10** `github/clientFor(user)`: builds a `createGitHubClient` with the user's decrypted
      token and caches it per user (small LRU, e.g. 100 entries, 30-min TTL) so each user has their
      own throttle state and serial search queue. Maps a 401 to `TokenRevokedError` (A.8).

### Plans and quotas
- [x] **A.11** `plans/plans.ts` (reads `plans.json`, §6.11):
      - `effectivePlan(user)`: `admin` if `user.githubId` ∈ `ADMIN_GITHUB_IDS` (never stored, so it
        can't be forged through the API); else `pro` if `user.plan === 'pro'` and
        (`planExpiresAt` is empty or in the future); else `free`.
      - `limitsFor(user)` and `can(user, feature)`.
      - Tests (`test.each`): admin id → admin; pro not expired → pro; pro expired → free; unknown
        plan → free; ADMIN_GITHUB_IDS parsing (spaces, empty, junk).
- [x] **A.12** `plans/quota.ts` with the `UsageCounter` model (§5). `consume(user, key)` is
      **atomic**: `findOneAndUpdate({ userId, day, [`counters.${key}`]: { $lt: limit } }, { $inc: … }, { upsert })`,
      handling the duplicate-key race when the day's document doesn't exist yet. Returns
      `{ allowed, used, limit, resetsAt }`; a `null` limit means unlimited. Keys: `freshFetches`,
      `prSyncs`, `gsocRefreshes`. A blocked call returns
      `429 { code: 'QUOTA_EXCEEDED', feature, limit, used, resetsAt }`; a plan-feature block returns
      `403 { code: 'PLAN_LIMIT', feature, requiredPlan: 'pro' }`.
      Test: 20 parallel `consume` calls with a limit of 10 allow **exactly 10**; admin is never
      blocked; counters roll over at 00:00 UTC.
- [x] **A.13** Plan endpoints:
      - `GET /api/plan` → `{ plan, limits, usage, resetsAt }` (powers the usage meter).
      - Admin only (`403` otherwise): `GET /api/admin/users` (login, plan, createdAt, lastLoginAt,
        points, today's usage), `POST /api/admin/users/:githubId/plan { plan: 'free' | 'pro', expiresAt? }`
        for manual Pro grants. Admin actions are logged (user, target, change).

### Privacy
- [x] **A.14** `DELETE /api/me` (body must contain the user's login to confirm): delete the `User`,
      their `Claim`s, `PullRequest`s, `UsageCounter`s and sessions; best-effort revoke the OAuth
      token at GitHub (`DELETE /applications/{client_id}/token`); respond and clear the cookie.
      Test: after deletion nothing referencing that user remains.

### Client (about 45% of this slice)
- [x] **A.15** `/login` page: "Sign in with GitHub", tagline, and a plain statement of what we access
      ("read-only; we never post, comment, star or open PRs"). Shows friendly messages for
      `?error=` codes and `TOKEN_REVOKED`.
- [x] **A.16** App shell: `useMe()` (TanStack Query), `RequireAuth` route wrapper, header with avatar,
      plan badge (Free/Pro/Admin), **usage meter** ("7 of 10 fresh searches left today", from
      `/api/plan`), logout. An `UpgradePrompt` component shown on `QUOTA_EXCEEDED` / `PLAN_LIMIT`
      (for now it says "Pro is granted by the admin" with a contact link; billing comes later).
- [x] **A.17** `/settings`: preferred languages, weekly goal, plan card (limits table), and a
      **danger zone** for account deletion (type your login to confirm). `/admin` (visible only
      when `plan === 'admin'`): user table + grant/revoke Pro with an optional expiry date.

### Tests and acceptance
- [x] **A.18** Supertest + MSW (mock `github.com/login/oauth/*` and `api.github.com/user`) +
      mongodb-memory-server:
      - OAuth happy path creates the user, sets a session cookie, and the session id **changes**
        after login; `state` mismatch is rejected; a failed token exchange redirects with an error.
      - The stored token is **not** plaintext in MongoDB.
      - `requireAuth`: signed-out → `401`; signed-in sees only their own `/api/me`.
      - **Isolation:** user A cannot read or modify user B's data (extended again in §13.1).
      - CSRF: a `POST` with a foreign `Origin` → `403`.
      - Rate limit: the (N+1)th request in a minute → `429`.
      - `ADMIN_GITHUB_IDS` promotes on login; non-admins get `403` on `/api/admin/*`.
      - Expired Pro is treated as Free; revoked token → `TOKEN_REVOKED` and the session is destroyed.
- [x] Component tests: `RequireAuth` redirects when signed out; usage meter; `UpgradePrompt`.

**Implementation notes:** the session store waits for a *successful* DB connection (Mongoose's `asPromise()`
rejects on the first failed attempt and crashed the server, see `test/auth/sessionStore.test.ts`); while the
database is down, sessions are skipped and signed-in routes answer `503 DB_UNAVAILABLE`. Unknown `/api` paths
return JSON 404. Public routes: `/api/health`, `/api/auth/*`, `/api/config/levels`, `/api/points/preview`.

**Acceptance:** I can sign in with my GitHub account locally, see "Admin" and unlimited usage; a
second GitHub account signs in as Free with its own empty progress and cannot see mine; the free
limits are enforced by the server (verified by tests, not just by hiding buttons); deleting the
second account removes all of its data.

---

## 8. Phase 1 — GitHub client + fetching

### 8.1 Identity: superseded by Phase A (§7A)
The single-user bootstrap was built first and is **replaced** by GitHub OAuth in slice 5.
- [x] **1.1–1.4** single-user `bootstrapUser`, `/api/me`, optional `basicAuth` (to be removed in A.2).

### 8.2 GitHub client (`server/src/github/client.ts`)
- [x] **1.6** `createGitHubClient({ token })` → `new Octokit({ auth: token, throttle: {...} })` (built). Phase A adds
      `clientFor(user)` so every user has their own client, throttle state and search queue.
      Throttle handlers: on primary rate limit, retry once if `retryAfter < 60s`, otherwise
      fail with a clear error; on secondary rate limit, retry once after `retryAfter`.
      (Check the current octokit.js docs for the exact option names.)
- [x] **1.7** Run **search calls one at a time** (a simple promise chain/mutex) to avoid burst limits.
- [x] **1.8** Wrapper functions (all query strings live in `queries.ts`):
  - `searchRepos(q)` → `GET /search/repositories` (`sort=stars`, `order=desc`, `per_page=100`)
  - `searchIssues(q, page)` → `GET /search/issues` (`per_page=100`). GitHub has been rolling out a
    new issue-search syntax, so check the docs and keep this in one place.
  - `graphql(query, vars)`
  - `getCommunityProfile(owner, repo)` → `GET /repos/{o}/{r}/community/profile`
  - `getContributorsCount(owner, repo)` → `GET /repos/{o}/{r}/contributors?per_page=1&anon=true`,
    read the `last` page number from the `link` header
  - `getPull(owner, repo, n)`, `listPullFiles(owner, repo, n)`, `getIssue(owner, repo, n)`
- [ ] **1.9** Tests: MSW handlers (client tests done with inline handlers; add recorded fixtures in `server/test/fixtures/` when stages A–C need them).

### 8.3 Fetching (on demand, with cache)

**Two kinds of filters:**
| Kind | Fields | When changed |
|---|---|---|
| Fetch filters | `languages[]`, `minStars`, `topics[]` | Call GitHub only if there's no fresh cache for this search |
| View filters | level, tier, health, labels, sort, competition… | Query MongoDB only |

**`buildSearchKey`**: lowercase, sorted, deterministic, e.g. `lang=java,python|minStars=100|topics=`.

**`searchService.search(user, fetchFilters, force)`:**
```ts
const key = buildSearchKey(fetchFilters);
const cache = await FetchCache.findOne({ searchKey: key });
const fresh = cache?.status === 'DONE' && hoursSince(cache.fetchedAt) < cfg.issueTtlHours;
if (fresh && !force) return { key, status: 'DONE' };                    // instant, no GitHub call

// Atomic claim of the job slot: only succeeds if there is no live PENDING/RUNNING job.
// A job is "live" if status is PENDING/RUNNING AND updatedAt is newer than runningTimeoutMinutes.
const claimed = await FetchCache.findOneAndUpdate(
  { searchKey: key, $nor: [{ status: { $in: ['PENDING', 'RUNNING'] }, updatedAt: { $gt: minutesAgo(cfg.runningTimeoutMinutes) } }] },
  { $set: { status: 'PENDING', error: null } },
  { upsert: true, new: true },
);   // an upsert race throws a duplicate-key error on the unique searchKey → catch it and treat as "already running"
if (!claimed) return { key, status: cache.status };                       // someone else is fetching

void runFetchJob(user, key, fetchFilters);                               // in-process, not awaited
return { key, status: 'PENDING', hasStale: cache?.status === 'DONE' };   // UI shows old results meanwhile
```
`runFetchJob` sets RUNNING, does steps A–D, then DONE (or FAILED with `error`). It touches
`updatedAt` after every step (a heartbeat). Wrap the whole thing in try/catch so a failure never
crashes the server.

**Stuck jobs:** the job lives in the server process, so a restart/deploy kills it and leaves the
doc `RUNNING` forever. Two defences: (1) on startup, `FetchCache.updateMany({ status: { $in: ['PENDING','RUNNING'] } }, { $set: { status: 'FAILED', error: 'Server restarted during fetch' } })`;
(2) the `runningTimeoutMinutes` staleness check above (also covers a hung job).

**Plans, quotas and concurrency (depends on §7A):**
- `search()` runs with the **requesting user's** GitHub client (`clientFor(user)`), so each user's
  own rate limit is used. A fresh shared cache costs nothing and is returned immediately.
- Before starting a job: (1) check `maxLanguagesPerSearch` → `403 PLAN_LIMIT` if exceeded;
  (2) **only when this call actually claims the job slot**, `consume(user, 'freshFetches')`.
  Joining an existing PENDING/RUNNING job is free. A forced refresh (`force: true`) costs one fetch.
- **Quota exhausted:** if any previous results exist (stale `DONE` cache) return
  `{ status: 'DONE', stale: true, quota: { used, limit, resetsAt } }` so free users can keep
  browsing shared data; otherwise `429 QUOTA_EXCEEDED`.
- **Global concurrency cap:** at most `maxConcurrentFetchJobs` (`cache.json`) jobs run at once in
  this process; extra jobs wait in an in-memory FIFO and stay `PENDING`. (Moving jobs to a real
  queue is only needed with more than one server instance; see §15.)
- `recheck` uses the requesting user's client and respects `recheckCooldownMinutes`.
- After each job: delete stale unclaimed issues (see §13.7 data hygiene).

- [x] **1.10 Step A: repos.** For each language:
  ```
  language:{lang} stars:>={minStars} pushed:>{today-90d} archived:false good-first-issues:>2
  ```
  plus the same query with `help-wanted-issues:>2`. Add `topic:{t}` per topic. 1 page (100) each.
  Union, dedupe, upsert `Repo`. Add `starter-repos.json` entries when the language matches.
- [x] **1.11 Step B: issues.** GitHub rejects search queries longer than ~256 characters, so
  **build batches by length, not by a fixed count** (docs say the 256-char cap excludes qualifiers and operators, so batches may fit more than expected; verify live): keep adding `repo:owner/name` terms until the
  full query string would exceed `searchQueryMaxChars` (`cache.json`), then start a new batch
  (expect ~4–6 repos per batch). Put this in a pure function `batchReposByQueryLength()` with a
  unit test (long names, one huge name, empty list).
  ```
  repo:a/b repo:c/d ... is:issue is:open no:assignee -linked:pr
  ```
  Up to 3 pages per batch. Upsert `Issue`. The search budget is 30 requests/minute; the serial
  queue from 1.7 handles it, but log the number of search calls per job so you can see it.
- [x] **1.12 Step C: repo details (GraphQL)**, only for repos whose `statsRefreshedAt` is older than
      `repoStatsTtlDays`. Batch `graphqlRepoBatchSize` (default 5) repos per request using aliases
      (`r0: repository(...) {...}`). This query is heavy (nested PR comments/reviews + file blobs);
      keep batches small and log the `rateLimit { cost remaining }` field so cost surprises are
      visible. If a batch is rejected for complexity/node limits, split it in half and retry:
  ```graphql
  repository(owner: $owner, name: $name) {
    stargazerCount forkCount pushedAt isArchived
    licenseInfo { spdxId }
    primaryLanguage { name }
    languages(first: 5, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } }
    repositoryTopics(first: 10) { nodes { topic { name } } }
    workflows: object(expression: "HEAD:.github/workflows") { __typename }
    pkg: object(expression: "HEAD:package.json") { ... on Blob { text } }
    pom: object(expression: "HEAD:pom.xml") { ... on Blob { text } }
    req: object(expression: "HEAD:requirements.txt") { ... on Blob { text } }
    contributing: object(expression: "HEAD:CONTRIBUTING.md") { ... on Blob { text } }
    pullRequests(last: 30, states: [MERGED, CLOSED]) {
      nodes {
        createdAt mergedAt author { login __typename }
        comments(first: 5) { nodes { createdAt author { login __typename } } }
        reviews(first: 5)  { nodes { createdAt author { login __typename } } }
      }
    }
  }
  rateLimit { cost remaining resetAt }
  ```
  **Ignore bots.** An author is a bot if `__typename === 'Bot'` or `login` ends in `[bot]`
  (also skip a small list in config such as `dependabot`, `renovate`, `github-actions`). Bot-authored
  PRs are excluded from `mergeRate`; bot comments/reviews never count as a "reply".
  (If root CONTRIBUTING.md is missing, try `.github/CONTRIBUTING.md` and `docs/CONTRIBUTING.md`.)
  Compute:
  - `mergeRate` = merged / all closed, **over human-authored PRs only** (null if fewer than 5)
  - `medianReplyHours` = median of (first **human** comment/review by someone other than the PR
    author − PR `createdAt`); PRs with no human reply are skipped (null if fewer than 5 samples)
  - `detectedTech` via `tech-detection.json`; `hasCi` = workflows object exists
  - `aiPolicy` = `MENTIONED` if the CONTRIBUTING text matches
    `/\b(LLMs?|Copilot|ChatGPT|Claude|Gemini|AI[- ](generated|assisted|tools?|policy|contributions?)|(generated|written|assisted) (by|with) (an? )?(AI|LLM))\b/i`
    (case-sensitive bare `AI` is too noisy, and plain "generated" matches "auto-generated" docs, so
    neither is used alone). `NONE` if CONTRIBUTING exists without a match, `UNKNOWN` if there's no
    CONTRIBUTING. Add unit tests with a few real-looking CONTRIBUTING snippets (true and false hits).
  - `hasContributing`, `hasCoc` from the community profile; `contributorsCount` from 1.8
  - `health` (§9.4)

  Then `Issue.updateMany({ repoId }, { $set: { repo: snapshot } })`.
- [x] **1.13 Step C2: issue competition (GraphQL, batch issues by node ID with `nodes(ids: [...])`):**
  ```graphql
  ... on Issue {
    comments(last: 20) { nodes { body } }
    timelineItems(itemTypes: [CROSS_REFERENCED_EVENT], first: 20) {
      nodes { ... on CrossReferencedEvent { source { ... on PullRequest { state } } } }
    }
  }
  ```
  - `claimComments` = comments matching
    `/(can i (work|take)|i('d| would) like to work|assign (it to )?me|i('m| am) working on|\/assign)/i`
  - `linkedPrAttempts` = cross-referenced PRs with `state === 'OPEN'`
  - (The search query's `-linked:pr` already drops issues with *linked* PRs; this step additionally
    catches PRs that merely mention the issue, and is what the recheck endpoint reuses.)
- [x] **1.14 Step D: classify** each new/changed issue (Phase 2) and save.

### 8.4 Routes
- [x] `POST /api/search` body `{ languages, minStars, topics, force? }` → `{ searchKey, status, hasStale, stale?, quota? }`;
      errors `403 PLAN_LIMIT`, `429 QUOTA_EXCEEDED` (§7A A.12). Requires sign-in.
- [x] `GET /api/search/:key/status` → `{ status, fetchedAt, error }` (the client polls every 2s)
- [x] `GET /api/issues/:id/recheck` → live `getIssue` + linked-PR check, update the doc, return it.
      Skip the GitHub call if `lastCheckedAt` is within `recheckCooldownMinutes`.

**As built (decisions from live testing on 2026-11-27):**
- One issue search accepts at least 30 `repo:` qualifiers (qualifiers don't count toward the 256-char
  limit), so batches are capped by count: `maxReposPerIssueQuery: 25`, `issuePagesPerQuery: 1`.
- At most `maxReposPerSearch: 50` repos per search, picked evenly across the star-sorted results so
  small, mid-size and big repos are all represented.
- GraphQL `contributingGuidelines` (covers root, .github/ and docs/) and `codeOfConduct` replace the REST
  community-profile call. Heavy GraphQL batches run 3 at a time.
- **Early results:** after step B the issues are classified with what is known and `FetchCache.partialAt`
  is set; the client shows them (repo health shows "checking…") and refreshes until the job is DONE.
- Live timings for one language: first results ~19s, done ~58s, 4 search calls (was ~180s before these
  changes). Every job logs per-step timings.
- A search that is not cached costs one fresh search; a refund happens if another request claims the job first.
- `GET /api/search/status?languages=…` reports a search's status by filters without starting it (used for
  bookmarked searches); `GET /api/issues?searchKey=` is the v1 list (newest first, 30 per page).

**Acceptance (Supertest + MSW + mongodb-memory-server):** met (`test/fetch/*`, fake GitHub in `test/fixtures/fakeGitHub.ts`).
- Searching "Java, minStars 100" fills the DB and ends in DONE.
- Repeating the same search within 6h returns DONE with **zero** GitHub requests (count MSW hits).
- `force: true` refetches.
- A mocked rate-limit response is handled without crashing; the job ends FAILED with a clear message.
- Two concurrent `POST /api/search` calls with the same key start **one** job (count MSW hits).
- A FetchCache left `RUNNING` with an old `updatedAt` is retried; startup resets orphaned
  `PENDING/RUNNING` docs to `FAILED`.
- `batchReposByQueryLength()` never returns a query over `searchQueryMaxChars`.
- Health inputs ignore bot PRs/comments (fixture with Dependabot PRs and a CLA bot reply).
- A free user at their daily limit still gets stale shared results (`stale: true`); with no cached
  results they get `429 QUOTA_EXCEEDED`.
- A cache hit and joining a running job do **not** consume quota; a new job and `force` do. 20
  concurrent searches with different keys by one free user consume exactly 10 fetches.
- With `maxConcurrentFetchJobs = 1`, a second job waits as `PENDING` until the first finishes.
- Each job uses the requesting user's token (assert the `Authorization` header in MSW).

---

## 9. Phase 2 — Classifier (tests first)

All pure functions in `server/src/classify/`, no I/O.

### 9.1 `normalizeLabels(raw: string[]): string[]`
| Raw labels | Canonical |
|---|---|
| `Good First Issue` | `good-first-issue` |
| `E-easy`, `C-bug` | `beginner`, `bug` |
| `difficulty: medium` | `difficulty-medium` |
| `size/XS` | `size-xs` |
| `kind/feature` | `enhancement` |
| `random-label` | *(none)* |

### 9.2 `complexity(issue, repo): number` (0–100)
```ts
labelScore      = labels.length ? Math.max(...labels.map(l => labelValues[l] ?? 0)) : noLabelDefault
                  // if labels exist but none are in labelValues → noLabelDefault
textScore       = Math.min(100,
                    lengthPart(body)                  // <300 chars:10, <1000:30, <3000:50, else 70
                  + (hasStackTrace(body) ? 10 : 0)    // /at [\w.$]+\(.*:\d+\)|Traceback \(most recent/
                  + Math.min(20, 5 * filePathCount(body))
                                                      // /[\w\-/]+\.(js|ts|tsx|jsx|py|java|go|rs|kt|rb|php|cs|cpp|c|h)\b/g
                  + Math.min(30, 10 * hardKeywordHits(body)))
discussionScore = Math.min(100, commentsCount * 8 + (labels.includes('needs-design') ? 20 : 0))
repoSizeScore   = Math.min(100, Math.log10(stars + 1) * 15 + Math.log10((contributors ?? 0) + 1) * 10)

C = 0.40*labelScore + 0.30*textScore + 0.15*discussionScore + 0.15*repoSizeScore
```

### 9.3 `mapLevel(C, labels, repo) → { level, tier, source, isDocsOnly, basePoints }`
```ts
// C is first stretched from classifier.json `slotRange` (35..65, see §9.5) onto 0..100:
//   C = clamp((C - minC) / (maxC - minC) * 100, 0, 100)
let slot  = Math.min(20, Math.floor((C / 100) * 21));
let level = Math.floor(slot / 3) + 1;
let tier  = (['EASY', 'MEDIUM', 'HARD'] as const)[slot % 3];
let source: 'AUTO' | 'MAINTAINER' = 'AUTO';
const isDocsOnly = labels.length > 0 && labels.every(l => l === 'docs' || l === 'typo');

// Rule 1: Level 1 is for docs issues, practice repos, and the very easiest slot of other issues
// (classifier.json `level1NonDocsMaxSlot`, default 0); other L1 slots become L2 EASY
if (level === 1 && !(isDocsOnly || repo.isPractice) && slot > cfg.level1NonDocsMaxSlot) { level = 2; tier = 'EASY'; }
// Rule 2: docs-only issues never go above Level 2
if (isDocsOnly && level > 2) { level = 2; tier = 'HARD'; }
// Rule 3: maintainer difficulty labels override the tier
const override = labels.find(l => l in maintainerOverrides);
if (override) { tier = maintainerOverrides[override]; source = 'MAINTAINER'; }
// Practice repos are always Level 1 Easy (this runs last and wins over every rule above)
if (repo.isPractice) { level = 1; tier = 'EASY'; }
// Note: a maintainer override changes only the tier, never the level
// (e.g. C=20 → L2, plus `size-xl` → L2 HARD).

basePoints = levels[level].points[tier];
```

**Required tests:**
| Case | Input | Expected |
|---|---|---|
| C=0, docs label | C=0, `[docs]` | L1 EASY |
| C=0, bug label | C=0, `[bug]` | L1 EASY (the very easiest slot; slots 1–2 of non-docs issues become L2 EASY, Rule 1) |
| C=50 | C=50, `[bug]` | slot 10 → L4 MEDIUM |
| C=100 | C=100, `[bug]` | slot 20 → L7 HARD |
| Docs with high C | C=60, `[docs]` | L2 HARD (Rule 2) |
| Maintainer override | C=50, `[bug, difficulty-hard]` | L4 HARD, MAINTAINER |
| Practice repo | any C | L1 EASY |

### 9.4 `health(repo): number` (0–100)
```ts
recency   = pushedWithin(30d) ? 1 : pushedWithin(90d) ? 0.5 : 0
reply     = medianReplyHours == null ? 0.3 : clamp(1 - medianReplyHours / (14 * 24), 0, 1)
merge     = mergeRate ?? 0.3
community = (Number(hasContributing) + Number(hasCoc) + Number(hasCi) + Number(!!license)) / 4
health    = Math.round(100 * (0.30*recency + 0.25*reply + 0.25*merge + 0.20*community))
```
Repos with `health < 30` are hidden by default (can be toggled on).

### 9.5 Calibration (before trusting the levels) ✅
- [x] Saved 187 real issues from 31 repos (136★ to 188k★, 5 languages, 4 star strata) to
      `server/test/fixtures/calibration/issues.json` by `npm run calibrate` (takes ~6 minutes because of
      search pacing; `npm run calibrate -- --offline` reuses the fixtures).
- [x] **Finding:** real complexity scores sit in a narrow band (p5 = 37.8, p50 = 51.0, p95 = 61.7), so
      the linear 0–100 → 21-slot map put 62% of issues in L4, and L1–L2 were almost empty (a beginner
      would have seen almost nothing). **Decision:** stretch `slotRange` 35..65 onto the slots
      (`classifier.json`). Result: L1 1%, L2 20%, L3 16%, L4 18%, L5 22%, L6 16%, L7 8%.
- [x] **L1 supply:** only ~1% of real issues are docs-only, so L1 was nearly empty. Allowing non-docs issues in
      the single easiest slot (`level1NonDocsMaxSlot: 0`, L1 EASY only) lifts L1 to ~4% (L2 17%, rest
      unchanged). Going wider (slots 0–1: 5%, 0–2: 9%) would put ordinary bug work into "Rookie".
- [x] 63% of real issues have no recognised label, so text and repo size drive most scores. Added a few
      genuine aliases (`bug fix`, `PR welcome`, …); the rest of the unmatched labels are project-specific.
- [x] Regression tests in `test/classify/calibration.test.ts` (level spread, docs rules, 3 pinned issues).
- Re-run `npm run calibrate` after changing weights or the dictionary, and revisit `slotRange` once real
  users' claimed/merged PRs exist (§15).

**Acceptance:** met. All tests pass; classifying 1,000 issues takes under 1 second; the calibration
report was read and the thresholds tuned.

---

## 10. Phase 3 — Scoring + levels (tests first)

### 10.1 Levels (`scoring/levels.ts`)
- [x] `levelFor(points)` = highest level with `minPoints <= points`.
- [x] `progress(points)` → `{ level, name, nextLevel, pointsNeeded, percent }`.

### 10.2 Claim locking
- [x] On claim, copy `issue.level`, `tier`, `basePoints` and the user's current level into
      `claim.locked`. They never change after that, even if the issue is reclassified.

### 10.3 `calculatePoints(pr, claim, repo, history)` (`scoring/points.ts`)
`history` = the user's earlier merged PRs (passed in, so the function stays pure).
```ts
if (!pr.mergedAt) return 0;                                       // only merged PRs score
if (repo.isPractice)
  return history.practiceScored < cfg.practiceRepoMaxScored ? cfg.practiceRepoPoints : 0;

const { level, tier, basePoints, userLevel } = claim.locked;      // or fallback (10.4)

if (pr.isDocsOnly && userLevel > cfg.docsOnlyMaxUserLevel) return 0;          // still tracked
if (tier === 'EASY' && history.easyInRepoAtLevel(repo, userLevel) >= cfg.maxEasyPerRepoPerLevel) return 0;

let points = basePoints * repoMultiplier(repo.stars);
if (level < userLevel) points *= cfg.belowLevelFactor;
if (history.isFirstInOrg(repo.owner)) points += cfg.bonusFirstPrInNewOrg;
// 2nd merged PR in the same repo: bonus scales with the task (not a flat number), and is not
// awarded for docs-only PRs, so it can't be farmed with tiny typo fixes
if (history.mergedInRepo(repo.fullName) === 1 && !pr.isDocsOnly)
  points += basePoints * cfg.bonusRepeatRepoFactor;
return Math.round(points);
```
- [x] Return a `breakdown` too (`base`, `multiplier`, `belowLevel`, `bonuses[]`, `capsApplied[]`) and
      save it on the PR so the UI can explain every number.
- [x] Docs-only PR = every changed file matches `/(\.md|\.mdx|\.rst|\.txt|\.adoc)$|^docs\//`, or the
      linked issue `isDocsOnly`.

**Required tests:**
| # | Scenario | Expected |
|---|---|---|
| 1 | PR not merged | 0 |
| 2 | User L1, first practice-repo PR | 10 |
| 3 | User L1, second practice-repo PR | 0 |
| 4 | User L3, L3 MEDIUM, 8k stars, first PR in org | 80×1.5 + 25 = **145** |
| 5 | User L3, L2 HARD, 300 stars, org seen before | 70×1.0×0.5 = **35** |
| 6 | User L3, docs-only PR | 0 |
| 7 | User L1, docs-only, L1 MEDIUM, 2k stars, first in org | 20 + 25 = **45** |
| 8 | 4th EASY in the same repo at the same user level | 0 |
| 9 | 2nd merged PR in the same repo, L3 EASY, 1k stars, org seen | 50 + 50 = **100** |
| 10 | 3rd merged PR in the same repo, L3 EASY, 1k stars | 50 |
| 11 | User L2, L2 EASY, 50 stars, org seen | 20×0.5 = **10** |
| 12 | 2nd merged PR in same repo, user L1, L1 MEDIUM (20), 1k stars, org seen | 20 + 20×1.0 = **40** (bonus scales with base) |
| 13 | 2nd merged PR in same repo, docs-only, user L2, L2 EASY (20), 1k stars, org seen | **20** (no repeat bonus for docs-only) |

(Test 9 still gives 50 + 50 = 100 because `basePoints` is 50 and the factor is 1.0.)

### 10.4 Merged PRs without a claim
- [x] If the PR closes an issue in our DB, use that issue's classification.
- [x] Otherwise: level = the user's level, tier = EASY, `unclassified: true`; the user can set the
      tier once in the UI, then it's locked.

### 10.5 Awarding (atomic + idempotent) ✅
- [x] `awardPullRequest({ prId, locked, repo })` (`scoring/award.ts`) scores a merged PR **once**:
      the PR is scored against the user's earlier *awarded* PRs (`scoring/history.ts`), then written with a
      conditional update `findOneAndUpdate({ _id, awardedAt: null }, { $set: { pointsAwarded, pointsBreakdown, awardedAt, scoring } })`.
      Only the call that wins that write counts; a PR that legitimately scores 0 is still marked awarded.
- [x] **Totals are derived, not incremented** (a change from the first draft, which used `$inc`): after an
      award, `user.totalPoints` = sum of the user's awarded PRs and `user.level` = `levelFor(total)`
      (`recomputeTotals`). A crash between two writes, a re-run, or a corrupted total all heal on the next
      award; points can never be double-counted or lost.
- [x] Awards for one user run one at a time in this process (`util/keyedMutex.ts`), so each PR sees a
      consistent history. (With several server instances this would need a DB-level lock; see §15.)
- [x] Sync must award a user's PRs **in `mergedAt` order** so history rules (2nd PR in a repo, EASY cap)
      are applied chronologically.
- [x] Tests: 8 parallel awards of one PR credit once; repeat-repo and EASY-cap rules via real history;
      practice repo once; org match is case-insensitive; other users' history is never mixed in.

### 10.6 "How points work" page (slice 4)
- [x] `GET /api/config/levels` (public, read-only): returns `levels.json` + `scoring.json`.
- [x] `POST /api/points/preview` (public, pure, rate-limited): body `{ userLevel, issueLevel, tier, stars,
      firstInOrg, repeatInRepo, docsOnly }` → `{ points, breakdown }` using `calculatePoints`.
- [x] Client `/how-it-works`: levels table (name, min points, points per tier, `taskExamples`) and a small
      **points calculator** form that calls the preview endpoint and shows the breakdown. Linked from the header.

**Acceptance:** all tests pass; `user.totalPoints` and `user.level` update when a PR is merged; the
`/how-it-works` page renders from config and its calculator matches the §10.3 test table.

---

## 11. Phase 4 — Feed, filters, sort, suggestions, UI

### 11.1 Feed (`GET /api/issues`)
Query params (validated with zod): `searchKey` (required), view filters (11.2), `sort`, `page`,
`size` (default 20). All queries read the **shared** `Issue` data; the person-specific parts (already
claimed, level gating) use `req.user`.

- [x] **Level gating (default):**
  - Issues with `level === user.level` (all tiers).
  - Plus `level === user.level + 1 && tier === 'EASY'`, returned with `locked: true` and
    `unlocksAt: minPoints(user.level + 1)`. Claim is disabled for locked issues.
  - **Level-1 exception:** because Level 1 is small (docs issues, practice repos, the easiest slot; ~4% of issues, §9.3
    Rule 1) the feed would be nearly empty. So when `user.level === 1`, Level 2 EASY issues are
    returned **unlocked and claimable** (no `locked` flag). They are locked into the claim at
    their own level/points (§10.2). Also surface the starter path (§11.5) at the top.
  - `showEasier=true` adds `level < user.level`, labelled "50% points".
- [x] **Default exclusions** (each can be toggled): `isAssigned`, `linkedPrAttempts > 0`,
      `repo.health < 30`, issues the user has already claimed.
- [x] **Widening:** if there are fewer than `minResultsBeforeWidening` results, include
      `widenSuggestions: ['pushedWindow' | 'minStars' | 'languages']`. The client shows a banner that
      offers to rerun the search wider. Never fill the list with wrong-level issues.
- [x] **How sorting works:** build one Mongo filter from the view filters, fetch up to 500 matches
      (`.lean()`), compute the fit score + effective points in JS, sort, then paginate in memory.
      That's plenty at this scale (at most 500 matches per request) and avoids complicated aggregation pipelines; revisit with real traffic.

**As built:** `feed/feedQuery.ts` (params + one Mongo filter, pure), `feed/feed.ts` (score, sort, paginate,
facets, widening), `suggest/fit.ts`. Measured ~20 ms per request on 5,000 issues including facets. The response
also returns `facets` (label/license/tech/language counts for the sidebar) and `truncated` when the 500 cap
is hit. Widening suggestions: `clearFilters`, `showEasier`, `showLowHealth`, `minStars`, `languages`.
The "already claimed" exclusion is wired in slice 9 (Claims) via `excludeIssueIds`.

### 11.2 View filters
`levels[]`, `tiers[]`, `minPoints`, `labels[]`, `minStars`, `maxStars`, `licenses[]`,
`pushedWithinDays`, `maxReplyHours`, `minMergeRate`, `unassignedNoPr` (default true),
`maxIssueAgeDays`, `maxComments`, `hasContributing`, `aiPolicy[]`, `tech[]`, `languages[]`,
`showEasier`, `showLowHealth`.

### 11.3 Sorts
| Key | Order |
|---|---|
| `recommended` (default) | fit score, highest first |
| `points` | basePoints × repo multiplier, highest first |
| `newest` | `createdAtGh`, newest first |
| `active` | `repo.pushedAt`, most recent first |
| `reply` | `repo.medianReplyHours`, fastest first (missing values last) |
| `mergeRate` | `repo.mergeRate`, highest first |
| `competition` | `commentsCount + 2*claimComments + 3*linkedPrAttempts`, lowest first |
| `stars` | `repo.stars`, highest first |

### 11.4 Fit score (`suggest/fit.ts`, 0–1)
```ts
language    = prefs.includes(repo.primaryLanguage) ? 1
            : repo.topLanguages.some(l => prefs.includes(l)) ? 0.5 : 0
health      = repo.health / 100
levelMatch  = issue.level === userLevel ? 1 : issue.level === userLevel + 1 ? 0.5 : 0.3
competition = 1 - Math.min(1, (commentsCount + 2*claimComments + 3*linkedPrAttempts) / 10)
reply       = repo.medianReplyHours == null ? 0.3 : clamp(1 - repo.medianReplyHours / (14*24), 0, 1)
fit = 0.30*language + 0.25*health + 0.20*levelMatch + 0.15*competition + 0.10*reply
```
Also return `whyChips`: up to 3 short reasons from the strongest parts, e.g. `"Java match"`,
`"maintainers reply in ~2 days"`, `"no competition"`.

### 11.5 Suggestions (`GET /api/suggestions`)
- [x] **Top 3 this week:** the 3 highest-fit unclaimed issues at the user's level across all cached
      searches. Computed on request; no background job.
- [x] **Next up:** after a merge, the highest-fit unclaimed issue in the **same repo** at the same or
      next tier.
- [x] **Starter path:** if `totalPoints < 100`, show the starter repos first.

**As built** (`suggest/suggestions.ts`, `GET /api/suggestions` → `{ top3, nextUp, starterPath, weekly }`):
Top 3 only uses *claimable* issues (own level, plus L2 EASY for Level-1 users; never locked, assigned, with a
PR or in a low-health repo), prefers the user's languages and picks at most one per repo. Next up uses the
latest merged PR's repo and its locked tier (same or next). The starter path is a 3-step checklist
(practice PR → first real merge → Level 2), the starter repos with a note each (`starter-repos.json`) and up
to 3 easy issues in them. `weekly` (merged since Monday 00:00 UTC vs `weeklyGoal`) was pulled forward from
§13.5. Measured ~43 ms per request on 20,000 issues (index `{ state, level, createdAtGh }`).

### 11.6 Client pages
The app shell, `/login`, `/settings`, `/admin` are built in §7A; `/privacy` and `/terms` in §13.7.
- [x] `/dashboard` (streak heatmap and GSoC meter come with slice 11) — level badge + progress bar, points, weekly goal, streak heatmap, Top 3,
      Next up, GSoC beginner meter (§13.4).
- [x] `/explore` (view filters, sort, URL state, recent filters, Pro presets via `/api/presets`, widening banner)
  - Top bar: fetch filters (languages, min stars, topics) + **Search** + **Refresh now**.
  - Sidebar: view filters (§11.2) + sort dropdown (§11.3).
  - **All filters and the sort are kept in the URL query string**; recent filters in localStorage
    (wrap in try/catch); **Pro** users can save named presets on the server (`/api/presets`, limit
    `maxSavedPresets`; Free sees an `UpgradePrompt`). The Search button shows the remaining fresh
    searches today, and **Refresh now** says it costs one.
  - While a fetch is PENDING/RUNNING: show stale results if `hasStale`, plus a "Fetching fresh
    results…" banner; poll the status every 2s with TanStack Query.
- [x] **`IssueCard`:** (Claim and Save buttons added in slice 9; the Docs drawer comes in slice 10)
  ```
  owner/repo  ⭐ stars  🍴 forks  license                    [📚 Docs]
  language chips · tech chips
  #number  title
  [L3] [🟡 Medium] [80 × 1.5 = 120 pts] [auto | maintainer]   🔒 if locked
  labels · opened Nd ago · N comments
  Health: last commit Nd · first reply ~Nh · NN% merged
          CONTRIBUTING ✓/✗  CoC ✓/✗  CI ✓/✗  AI policy: none / ⚠ read it / unknown
  Competition: unassigned · N linked PRs · N claims
  Why this: chip · chip · chip
  [Open issue] [Save] [Claim]                            checked Nh ago
  ```
  - Colours: Easy green, Medium amber, Hard red. Locked = greyed out, tooltip "Unlocks at N pts".
  - Opening a card calls `/recheck`; if it's now assigned or has a PR, show a warning and disable
    Claim.
- [x] **`DocsPanel`** (side drawer): repo CONTRIBUTING → repo `docs/` folder (if any) → official docs for
      the top 3 languages → detected tech docs.
- [x] `/tracker` (kanban, manual moves, remove; the merged-PR breakdown and resume bullet come with slice 11) — kanban by claim state; merged PRs show the points breakdown and an editable resume
      bullet.
- [x] `/learn` — learning resources by tag, programs, templates (§12.3).
- [ ] `/settings` — preferred languages, weekly goal, plan card, delete account (built in §7A).

**Acceptance:** changing any view filter makes **zero** GitHub calls (Supertest + MSW hit count);
filters survive a page reload via the URL; component tests for IssueCard states (normal, locked,
stale, warning).

---

## 12. Phase 5 — Help + learning hub

- [x] **12.1** `GET /api/repos/:id/docs` → ordered links: CONTRIBUTING, repo docs folder, language
      docs (top 3 by bytes), tech docs (from `detectedTech`).
- [x] **12.2** `GET /api/resources` → `{ learning, programs, templates }`.
- [x] **12.3 Templates** (copy-to-clipboard; the app never posts them):
  - **Asking to work on an issue:**
    > Hi! I'd like to work on this. My plan: {1–2 line approach}. Is that OK, and is there anything
    > I should know before starting?
  - **PR description:**
    > **What:** {change} · **Why:** Fixes #{n} · **How tested:** {steps/tests} · **Notes:** {anything
    > reviewers should know}
  - **Polite follow-up (after 7 days):**
    > Hi, gently checking in on this when you have time. Happy to make any changes needed.
- [x] **12.4** A link-check script, `npm run check-links`, that requests every URL in the config
      files and reports anything that isn't 2xx/3xx. It isn't part of `npm test` or CI.

**As built:** `resources/docsLinks.ts` orders CONTRIBUTING → README → docs/ folder → top 3 languages → detected tech
(links come from `tech-docs.json`, with reference/testing extras and notes). The docs/ folder is detected by one more
field in the existing GraphQL details query (`docsDir`, no extra call). `GET /api/resources` is public; the Learn
page (`/learn`) is public too. Templates live in `templates.json`; the Docs drawer prefills `{issue}`.
`npm run check-links` (54 links): one dead C4GT page was replaced by the C4GT homepage.

**Acceptance:** met. A repo with `package.json` containing `express` + `mongoose` shows CONTRIBUTING →
JavaScript/TypeScript docs → Express docs → MongoDB docs.

---

## 13. Phase 6 — Tracker, PR sync, CV export, deploy

### 13.1 Claims
- [x] `POST /api/claims { issueId }`: reject locked/assigned issues; lock the points (§10.2).
- [x] `PATCH /api/claims/:id { state }`: manual moves for WATCHING → COMMENTED → ASSIGNED.
- [x] Enforce `maxActiveClaims` (claims not yet MERGED/CLOSED) → `403 PLAN_LIMIT`. Store `issueRef`
      (title, url, repoFullName, number) on every claim.
- [x] **Isolation tests:** user B gets `404` (not `403`, so existence isn't leaked) for user A's claim on
      `GET/PATCH/DELETE`; the claims list contains only the caller's claims.

**As built** (`tracker/claims.ts`, `routes/claims.ts`, `models/Claim.ts`):
- The card's **Claim** creates a claim in `COMMENTED` ("I'm going for it"); **Save** creates one in `WATCHING`.
- `maxActiveClaims` counts `COMMENTED`, `ASSIGNED`, `PR_OPEN`, `CHANGES_REQUESTED` only: saved (`WATCHING`) issues
  are free, so bookmarking never hits a paywall. Moving a saved issue into an active state checks the limit.
- A claim is refused for closed (`409 ISSUE_CLOSED`) or assigned (`409 ISSUE_ASSIGNED`) issues and for levels the user
  can't see yet (`403 LOCKED`; same rule as the feed). Duplicates return `409 ALREADY_CLAIMED` with the claim id.
- Claims keep a `history` of state changes. `GET /api/claims` adds the latest issue data and the XP a merge would earn.
- Claimed and saved issues are hidden from the feed (view toggle `showClaimed` shows them with `claimState`) and
  never suggested. Account deletion deletes claims. The fetch job never deletes a claimed issue.
- `DELETE /api/claims/:id` removes a claim (with an "are you sure?" in the Tracker).

### 13.2 PR sync (`POST /api/prs/sync`)
Runs with the signed-in user's token. Automatically on login if `lastPrSyncAt` is older than 6 hours
(not charged); the manual **Sync** button consumes `prSyncs` (`429 QUOTA_EXCEEDED` when out).
- [x] **Two sources, merged and deduped by `(repoFullName, number)`:**
  1. *New/changed PRs:* `is:pr author:{login} -user:{login} updated:>{lastPrSyncAt − 1 day}`
     (all time on the first sync). Use `updated:`, **not** `created:` — a PR opened weeks ago and
     merged today must still be picked up.
  2. *Known open PRs:* every stored `PullRequest` of this user with `state: 'OPEN'` (or a claim in
     `PR_OPEN` / `CHANGES_REQUESTED`) is re-fetched with `getPull`, so merges/closures are
     detected even if the search misses them.
  Then `getPull` + `listPullFiles` for each. Set `lastPrSyncAt` only after the run succeeds.
- [x] Link a PR to a claim if its body references the claimed issue
      (`/(close[sd]?|fix(e[sd])?|resolve[sd]?) #(\d+)/i`, or the issue URL), or the issue's timeline
      shows the PR.
- [x] Update claim states: PR_OPEN / CHANGES_REQUESTED (latest review state) / MERGED / CLOSED.
- [x] The first time `mergedAt` is set → `calculatePoints` → award using the atomic, idempotent
      procedure in §10.5 → recompute `user.level`. Never award the same PR twice.
- [x] Tests: (a) a PR created 30 days before `lastPrSyncAt` and merged after it is awarded on the
      next sync; (b) running sync twice (or concurrently) credits points once.
- [x] `POST /api/prs/claim { commitUrl, issueId? }`: for rebase/cherry-pick merges. Check that the commit
      exists on the default branch and its author matches the user; save with `verified: false` and
      show an "unverified" chip.

**As built** (`tracker/prSync.ts`, `routes/prs.ts`): a PR is linked to a claim through its description only
(closing keywords like "Fixes #12", "closes owner/repo#12", or the issue URL); the timeline check was skipped
because it costs a call per PR and the description covers nearly every real case. Reviews are read only for open
PRs linked to a claim; files only for merged, not-yet-scored PRs (docs-only detection). Merges are scored oldest
first; unclassified PRs use the user's level at that moment. The user can pick the tier of an unclassified PR once
(`PATCH /api/prs/:id { tier }`, re-scored against PRs merged before it). Commit claims use a negative number
derived from the SHA (they have no PR number). Sign-in triggers a free background sync when the last one is over
6 hours old. Live check against real GitHub: 7 PRs synced in 4.6 s, 5 merges scored, a second sync scored nothing new.
Resume bullets drop "docs:"/"fix(x):" prefixes and keep acronyms.

### 13.3 CV export
- [x] Prefilled resume bullet per merged PR:
      `Contributed {short change} to {repo} ({stars}★); merged in PR #{n}.` (editable).
- [x] `GET /api/export/resume.tex` (LaTeX `\item` list with links) and `GET /api/export/resume.md`. Formats are gated by `plan.resumeFormats` (`.tex` is Pro →
      `403 PLAN_LIMIT` for Free). Only the caller's own PRs are exported.

### 13.4 GSoC beginner meter
The result is cached on `User.gsocCache` for 24 hours; a refresh consumes `gsocRefreshes`.
- [x] Count PRs + issues the user opened in repos they don't own:
      `is:pr author:{login} -user:{login}` and `is:issue author:{login} -user:{login}`.
- [x] Show `N / 10`: green under 7, amber 7–9, red 10+, with the note: "GSoC counts people with fewer
      than ~10 open-source PRs/issues as beginners. Check the official FAQ before relying on this."

### 13.5 Progress widgets
- [x] Streak heatmap from `mergedAt` dates; weekly goal (merged this week vs `weeklyGoal`).

### 13.6 Deploy
- [x] (ready: `render.yaml`, `npm run ci:all && npm run build`, `npm start`; verified from a clean checkout) One Node service (Render / Railway / Fly.io; check current pricing) running
      `npm run build && npm start` with the built client; MongoDB Atlas free cluster.
- [ ] (documented in README → Deploy; to do when deploying) Set production env vars (`MONGODB_URI`, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`,
      `GITHUB_CLIENT_ID/SECRET`, `GITHUB_CALLBACK_URL`, `APP_ORIGIN`, `ADMIN_GITHUB_IDS`, `NODE_ENV=production`)
      and register the **production** OAuth app. Keep `trust proxy` enabled.
- [x] (screenshots after the frontend redesign) README: what it is, screenshots/GIF, a simple architecture diagram, how scoring works, how to run
      locally, how it's tested.

### 13.7 Launch readiness (slice 12)
- [x] **Legal pages:** `/privacy` and `/terms` (plain language): what we store (GitHub id, login,
      avatar, encrypted token, progress), what we never do (write to GitHub), how to delete
      everything (A.14), and that data comes from public GitHub APIs.
- [x] **Data hygiene:** after each fetch job, delete `Issue`s with `lastCheckedAt` older than 45 days
      that no `Claim` references (Claims keep an `issueRef` snapshot, so the tracker still works).
      `UsageCounter` has a TTL index. Atlas free tier is 512 MB: log collection sizes at startup.
- [x] (`scripts/backup.sh` + README; scheduling it is a deploy-time step) **Backups:** the Atlas free tier has no automated backups; before real users, either upgrade
      or schedule `mongodump` and note it in the README.
- [x] (Sentry skipped for now: optional; uptime monitor is a deploy-time step) **Observability:** structured logging (method, path, status, duration, user id — never tokens),
      a global error handler that returns `{ code, message }`, optional Sentry for server + client
      errors, and an uptime monitor pointed at `/api/health`.
- [x] **Hardening check:** no secrets in logs or responses (test that `/api/me` never includes
      `tokenEnc`); `npm audit` clean or reviewed; CSP verified in the built app.
- [x] **Onboarding:** first sign-in shows a 3-step welcome (pick languages → run a first search →
      claim a starter issue), and an empty-state on every page that explains what to do next.

**As built:** JSON request logs in production (`middleware/requestLog.ts`; path captured before routing rewrites it),
`X-Request-Id` on every response and in 500 bodies, malformed JSON → 400, `/api/health` with version and uptime,
database size logged at startup (`dbStats.ts`). `npm audit`: 0 vulnerabilities (server, client, root). The production
build was served locally with `NODE_ENV=production`: strict CSP (`script-src 'self'`, the built page has no inline
scripts), HSTS, nosniff, frame protection, SPA routes and JSON 404s. Legal pages `/privacy` and `/terms`, footer
links, an error boundary, the first-run checklist (`/api/me` → `onboarding`), empty states on every page.
`.gitattributes` normalises line endings to LF for Linux hosts.

**Acceptance:** a real merged PR shows up after sync with the right points and breakdown; production
sign-in works for me (Admin) and for a second test account (Free); the launch-readiness list above is complete.

---

## 14. Out of scope (do NOT build)

- ❌ Anything that writes to GitHub: comments, PRs, assigning, starring.
- ❌ LLM-generated PRs, comments or code suggestions.
- ❌ Social features, leaderboards, teams, public profiles.
- ❌ Payment/billing integration (Stripe/Razorpay) until real users ask: Pro is granted manually by an admin (§7A A.13).
- ❌ Users pasting their own API keys (OAuth replaces it), email notifications, mobile apps, org/team accounts.
- ❌ Microservices, external job queues, Redis, GraphQL server. (Docker only as an optional deploy detail.)
- ❌ Scraping GitHub HTML.
- ❌ Points or badges for opened-but-not-merged PRs; penalties for closed PRs.
- ❌ Background schedulers (except the optional §15 item, after MVP).

---

## 15. Optional, after MVP only

- [ ] A simple `setInterval` refresh every few hours for 2–3 **watched** repos, so new
      `good first issue`s show up early.
- [ ] Tune `classifier.json` weights by comparing real merged-PR sizes (`filesChanged`, `additions`)
      with the predicted tier; write up the result in the README.
- [ ] One Playwright e2e test: search (mocked) → filter → claim.
- [ ] **Billing:** Stripe (or Razorpay for India) checkout + a webhook that sets `plan: 'pro'` and `planExpiresAt`.
      No other code should need to change.
- [ ] **Job queue** (e.g. BullMQ + Redis) when running more than one server instance or when fetch jobs
      outgrow one process; `maxConcurrentFetchJobs` hitting its cap is the signal.
- [ ] **Watched repos** (Pro): scheduled refresh for a few repos per user.
- [ ] A Dockerfile for deployment, if the host prefers containers.

---

## 16. Testing summary

| Layer | What | Tools |
|---|---|---|
| Unit | normalizeLabels, complexity, mapLevel, health, calculatePoints, fit, levels | Vitest (`test.each` tables) |
| API + DB | routes, search cache behaviour (incl. concurrent + stuck jobs), zero GitHub calls on view-filter changes, PR sync idempotency + late-merge pickup, `Secure` cookie behind proxy | Vitest + Supertest + mongodb-memory-server + MSW |
| GitHub client | rate-limit handling, pagination, `link` header parsing | Vitest + MSW |
| Client | IssueCard states, filters ↔ URL sync | Vitest + React Testing Library |
| Auth + security | OAuth flow, session fixation, token encryption at rest, CSRF origin check, rate limits, admin gating, per-user isolation | Vitest + Supertest + MSW + mongodb-memory-server |
| Plans + quotas | effective plan, atomic quota under concurrency, free/pro/admin limits, stale-results fallback | Vitest + Supertest |
| Calibration (manual) | classifier level/tier distribution on ~200 real issues | `npm run calibrate` |
| Links (manual) | every external URL resolves | `npm run check-links` |

Aim for ≥ 80% coverage on `classify/`, `scoring/`, `plans/` and `auth/tokenCrypto`.

---

## 17. Definition of done

- [ ] All phase acceptance criteria pass; CI green.
- [ ] Deployed with a public URL; sign-in works in production (me as Admin, a second account as Free).
- [ ] Free-tier limits are enforced server-side; account deletion removes all of a user's data; privacy and terms pages are live.
- [ ] README with screenshots, architecture and the scoring explanation.
- [ ] **Then stop building features and go make the first PR.** 🎯
