# OpenXP — Build Plan for Claude Code (Node + React + MongoDB, TypeScript)

> **OpenXP** — *Open Source. Made Fun.*

> A personal open-source contribution finder + game-style progress tracker.
> Find issues that fit your level → claim → get merged → earn points → level up.
>
> Name: OpenXP. Tagline: "Open Source. Made Fun."

---

## 0. How to use this file (instructions for Claude Code)

1. **Work one phase at a time, in order.** Don't start a phase until the previous phase's
   acceptance criteria pass.
2. After each task: run the tests, tick the checkbox here (`- [x]`), and commit using
   Conventional Commits (`feat:`, `fix:`, `test:`, `chore:`, `docs:`). (The folder must be a git
   repo first — see task 0.0.)
3. **Keep it simple.** No Docker, no monorepo tooling, no queues, no microservices, no extra
   frameworks. Two folders (`server/`, `client/`), plain npm. If something seems necessary but
   isn't listed, stop and ask the user.
4. **Ask before adding a dependency** that isn't in §2.
5. **Never commit secrets.** `.env` is gitignored; ship `.env.example`.
6. **The app is read-only toward GitHub.** Never post comments, open PRs, assign issues, or star.
   The GitHub token must be a **read-only** personal access token (public-repo read; no write scopes).
7. Phases 2 and 3 are **test-first**: write the listed test cases, then the code.
8. All tunable numbers (weights, thresholds, points, cache times) live in JSON files under
   `server/src/config/`. Never hardcode them.
9. GitHub's APIs change. Before writing the GitHub client, read the current docs
   (`https://docs.github.com/en/rest/search/search`, `https://docs.github.com/en/graphql`,
   `https://github.com/octokit/octokit.js`) and keep all query strings in **one** file
   (`server/src/github/queries.ts`).
10. TypeScript `strict: true` everywhere. No `any` unless commented why.

---

## 1. Goal and success criteria

**Goal:** help an absolute beginner go from first PR → regular contributor in established repos,
with a points system that only rewards **merged** PRs.

**Scope decision:** this is **only for me** (single user). So: **no OAuth, no sessions, no login
page.** The server reads one GitHub personal access token from `.env` (`GITHUB_TOKEN`), and on
startup upserts exactly one `User` from `GET /user`. There is no multi-user code. If it's deployed
publicly, an optional `APP_PASSWORD` (HTTP Basic auth middleware) keeps strangers from burning my
GitHub rate limit.

**MVP is done when:**
- [ ] The app knows who I am from my GitHub token (no login screen).
- [ ] I can search (language + min stars) and see issues matching **my current level**, each with
      a level + Easy/Medium/Hard badge, points, repo stars, health and competition info.
- [ ] Changing view filters/sort is instant and does **not** call GitHub.
- [ ] I can claim an issue and track it through a pipeline.
- [ ] When my PR is merged, points are added automatically and my level updates.
- [ ] Each repo shows its CONTRIBUTING link and official docs for its languages/frameworks.
- [ ] There's a learning hub and a programs page.
- [ ] It's deployed as **one** Node service + MongoDB Atlas, with a README and screenshots.

### Feature map (where each feature is specified)

| Feature | Sections |
|---|---|
| Single-user identity (PAT in `.env`) | §8.1 |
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
| **Auto-sync PRs via GitHub token** | §13.2 (runs on startup + sync button) |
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
| Auth | none (single user, PAT in `.env`); optional Basic auth via `APP_PASSWORD` |
| Validation | `zod` (request bodies/queries + env vars) |
| Client | React + Vite + TypeScript, React Router, TanStack Query, Tailwind CSS |
| Tests | Vitest (server + client), Supertest (API), `mongodb-memory-server` (DB), MSW (mock GitHub), React Testing Library |
| Dev convenience | `concurrently` (root `npm run dev` starts both) |
| CI | GitHub Actions: `npm ci && npm test && npm run build` in `server/` and `client/` |

**Not used (on purpose):** Docker, Next.js, Redux, GraphQL server, Passport, Playwright (optional
later), any job queue.

---

## 3. Repo layout

```
openxp/
├── package.json            # root: "dev" script only (concurrently)
├── .env.example
├── .github/workflows/ci.yml
├── README.md
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts        # starts server
│       ├── app.ts          # express app (exported for Supertest)
│       ├── env.ts          # zod-validated env
│       ├── db.ts           # mongoose connect
│       ├── models/         # User, Repo, Issue, FetchCache, Claim, PullRequest
│       ├── auth/           # currentUser bootstrap, optional basic-auth middleware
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
    └── src/{pages,components,api,hooks,types}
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
MONGODB_URI=mongodb://127.0.0.1:27017/openxp     # or your Atlas URI
GITHUB_TOKEN=                                       # PAT, read-only public access
APP_PASSWORD=                                       # optional; if set, Basic auth is required (use in prod)
```
Validate with zod in `env.ts` (`APP_PASSWORD` optional); crash at startup with a clear message if anything's missing.

---

## 5. Data model (Mongoose)

**Design rule:** issues store a **snapshot of the repo fields used for filtering/sorting**
(stars, health, language…), so the feed is a single `Issue.find()` with no `$lookup`.
When repo stats refresh, `Issue.updateMany({ repoId }, { $set: { repo: snapshot } })`.

```ts
// User
{
  githubId: number (unique), login: string, avatarUrl: string,
  preferredLangs: string[], weeklyGoal: number (default 1),
  totalPoints: number (default 0), level: number (default 1),
  lastPrSyncAt?: Date, createdAt, updatedAt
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
  createdAt, updatedAt
}  // unique index: { userId, issueId }

// PullRequest
{
  userId, repoFullName, number, url, title,
  state: 'OPEN' | 'CLOSED' | 'MERGED', mergedAt?: Date,
  claimId?: ObjectId, verified: boolean (default true), isDocsOnly: boolean,
  filesChanged?: number, additions?: number, deletions?: number,
  pointsAwarded: number (default 0), awardedAt?: Date,   // awardedAt set once, even when points = 0
  pointsBreakdown?: { base, multiplier, belowLevel, bonuses: {name, points}[], capsApplied: string[] },
  resumeBullet?: string, unclassified?: boolean
}  // unique index: { repoFullName, number }
```

**Indexes:**
- `Issue`: `{ repoId: 1 }`, `{ level: 1, tier: 1 }`, `{ 'repo.stars': -1 }`, `{ createdAtGh: -1 }`
- `Claim`: `{ userId: 1, state: 1 }`
- `PullRequest`: `{ userId: 1, mergedAt: -1 }`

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
  { "name": "C4GT Dedicated Mentoring Program", "url": "https://codeforgovtech.in/dedicated-mentoring-program/",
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
  "graphqlRepoBatchSize": 5
}
```
`runningTimeoutMinutes`: a `PENDING`/`RUNNING` FetchCache older than this is treated as dead (§8.3).
`searchQueryMaxChars`: GitHub search rejects queries over ~256 chars; leave headroom.

---

## 7. Phase 0 — Setup (Day 1)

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

## 8. Phase 1 — Auth + GitHub client + fetching (Days 2–6)

### 8.1 Identity (no OAuth)
- [x] **1.1** `bootstrapUser()` at startup: `GET /user` with `GITHUB_TOKEN` → upsert the single `User`
      (`githubId`, `login`, `avatarUrl`). Fail fast with a clear message if the token is invalid.
- [x] **1.2** `currentUser()` returns that user; routes use it directly (no `requireAuth`).
- [x] **1.3** `GET /api/me` → the user. `PATCH /api/me` → `preferredLangs`, `weeklyGoal`.
- [x] **1.4** Optional `basicAuth` middleware on everything except `/api/health`, enabled only when
      `APP_PASSWORD` is set (constant-time compare). Test both modes with Supertest.

### 8.2 GitHub client (`server/src/github/client.ts`)
- [x] **1.6** `getOctokit()` → `new Octokit({ auth: env.GITHUB_TOKEN, throttle: {...} })`.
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

- [ ] **1.10 Step A: repos.** For each language:
  ```
  language:{lang} stars:>={minStars} pushed:>{today-90d} archived:false good-first-issues:>2
  ```
  plus the same query with `help-wanted-issues:>2`. Add `topic:{t}` per topic. 1 page (100) each.
  Union, dedupe, upsert `Repo`. Add `starter-repos.json` entries when the language matches.
- [ ] **1.11 Step B: issues.** GitHub rejects search queries longer than ~256 characters, so
  **build batches by length, not by a fixed count** (docs say the 256-char cap excludes qualifiers and operators, so batches may fit more than expected; verify live): keep adding `repo:owner/name` terms until the
  full query string would exceed `searchQueryMaxChars` (`cache.json`), then start a new batch
  (expect ~4–6 repos per batch). Put this in a pure function `batchReposByQueryLength()` with a
  unit test (long names, one huge name, empty list).
  ```
  repo:a/b repo:c/d ... is:issue is:open no:assignee -linked:pr
  ```
  Up to 3 pages per batch. Upsert `Issue`. The search budget is 30 requests/minute; the serial
  queue from 1.7 handles it, but log the number of search calls per job so you can see it.
- [ ] **1.12 Step C: repo details (GraphQL)**, only for repos whose `statsRefreshedAt` is older than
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
- [ ] **1.13 Step C2: issue competition (GraphQL, batch issues by node ID with `nodes(ids: [...])`):**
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
- [ ] **1.14 Step D: classify** each new/changed issue (Phase 2) and save.

### 8.4 Routes
- [ ] `POST /api/search` body `{ languages, minStars, topics, force? }` → `{ searchKey, status, hasStale }`
- [ ] `GET /api/search/:key/status` → `{ status, fetchedAt, error }` (the client polls every 2s)
- [ ] `GET /api/issues/:id/recheck` → live `getIssue` + linked-PR check, update the doc, return it.
      Skip the GitHub call if `lastCheckedAt` is within `recheckCooldownMinutes`.

**Acceptance (Supertest + MSW + mongodb-memory-server):**
- Searching "Java, minStars 100" fills the DB and ends in DONE.
- Repeating the same search within 6h returns DONE with **zero** GitHub requests (count MSW hits).
- `force: true` refetches.
- A mocked rate-limit response is handled without crashing; the job ends FAILED with a clear message.
- Two concurrent `POST /api/search` calls with the same key start **one** job (count MSW hits).
- A FetchCache left `RUNNING` with an old `updatedAt` is retried; startup resets orphaned
  `PENDING/RUNNING` docs to `FAILED`.
- `batchReposByQueryLength()` never returns a query over `searchQueryMaxChars`.
- Health inputs ignore bot PRs/comments (fixture with Dependabot PRs and a CLA bot reply).

---

## 9. Phase 2 — Classifier (Days 7–8, tests first)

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
let slot  = Math.min(20, Math.floor((C / 100) * 21));
let level = Math.floor(slot / 3) + 1;
let tier  = (['EASY', 'MEDIUM', 'HARD'] as const)[slot % 3];
let source: 'AUTO' | 'MAINTAINER' = 'AUTO';
const isDocsOnly = labels.length > 0 && labels.every(l => l === 'docs' || l === 'typo');

// Rule 1: Level 1 is only for docs issues or practice repos
if (level === 1 && !(isDocsOnly || repo.isPractice)) { level = 2; tier = 'EASY'; }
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
| C=0, bug label | C=0, `[bug]` | L2 EASY (Rule 1) |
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

### 9.5 Calibration (before trusting the levels)
- [ ] Save ~200 real issues (sanitised, from 10+ repos of different sizes, via a one-off script) to
      `server/test/fixtures/calibration/`.
- [ ] `npm run calibrate` (dev-only script, not in CI) prints the distribution of `C`, level and
      tier, plus 5 sample titles per level. Expectation to check: levels 2–4 are well populated, and
      levels 5–7 appear mostly in big repos / hard-keyword issues. If L5–L7 are almost empty, tune
      `classifier.json` (e.g. raise `repoSize` weight or label values) **or** rescale `slot` in
      `levelMapper.ts`; record the decision in the README.
- [ ] Add 2–3 of the hand-labelled fixtures as regression tests so later tuning can't silently
      break the easy/hard ends.

**Acceptance:** all tests pass; classifying 1,000 issues takes under 1 second; the calibration
report has been read and the thresholds accepted (or tuned).

---

## 10. Phase 3 — Scoring + levels (Day 9, tests first)

### 10.1 Levels (`scoring/levels.ts`)
- [ ] `levelFor(points)` = highest level with `minPoints <= points`.
- [ ] `progress(points)` → `{ level, name, nextLevel, pointsNeeded, percent }`.

### 10.2 Claim locking
- [ ] On claim, copy `issue.level`, `tier`, `basePoints` and the user's current level into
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
- [ ] Return a `breakdown` too (`base`, `multiplier`, `belowLevel`, `bonuses[]`, `capsApplied[]`) and
      save it on the PR so the UI can explain every number.
- [ ] Docs-only PR = every changed file matches `/(\.md|\.mdx|\.rst|\.txt|\.adoc)$|^docs\//`, or the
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
- [ ] If the PR closes an issue in our DB, use that issue's classification.
- [ ] Otherwise: level = the user's level, tier = EASY, `unclassified: true`; the user can set the
      tier once in the UI, then it's locked.

### 10.5 Awarding (atomic + idempotent)
- [ ] Award with a conditional update so two overlapping syncs can't both pay out:
      `PullRequest.findOneAndUpdate({ _id, pointsAwarded: 0, awardedAt: null }, { $set: { pointsAwarded, pointsBreakdown, awardedAt: now } })`.
      Only if that returns a document, `User.updateOne({ _id }, { $inc: { totalPoints: pointsAwarded } })`
      and recompute `level`. (Add `awardedAt?: Date` to `PullRequest`, §5. A PR that legitimately
      scores 0 is still marked via `awardedAt`.)
- [ ] Test: run the award function twice in parallel for the same PR → user is credited once.

**Acceptance:** all tests pass; `user.totalPoints` and `user.level` update when a PR is merged.

---

## 11. Phase 4 — Feed, filters, sort, suggestions, UI (Days 10–13)

### 11.1 Feed (`GET /api/issues`)
Query params (validated with zod): `searchKey` (required), view filters (11.2), `sort`, `page`,
`size` (default 20).

- [ ] **Level gating (default):**
  - Issues with `level === user.level` (all tiers).
  - Plus `level === user.level + 1 && tier === 'EASY'`, returned with `locked: true` and
    `unlocksAt: minPoints(user.level + 1)`. Claim is disabled for locked issues.
  - **Level-1 exception:** because Level 1 only contains docs issues and practice repos (§9.3
    Rule 1) the feed would be nearly empty. So when `user.level === 1`, Level 2 EASY issues are
    returned **unlocked and claimable** (no `locked` flag). They are locked into the claim at
    their own level/points (§10.2). Also surface the starter path (§11.5) at the top.
  - `showEasier=true` adds `level < user.level`, labelled "50% points".
- [ ] **Default exclusions** (each can be toggled): `isAssigned`, `linkedPrAttempts > 0`,
      `repo.health < 30`, issues the user has already claimed.
- [ ] **Widening:** if there are fewer than `minResultsBeforeWidening` results, include
      `widenSuggestions: ['pushedWindow' | 'minStars' | 'languages']`. The client shows a banner that
      offers to rerun the search wider. Never fill the list with wrong-level issues.
- [ ] **How sorting works:** build one Mongo filter from the view filters, fetch up to 500 matches
      (`.lean()`), compute the fit score + effective points in JS, sort, then paginate in memory.
      That's plenty for a single user and avoids complicated aggregation pipelines.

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
- [ ] **Top 3 this week:** the 3 highest-fit unclaimed issues at the user's level across all cached
      searches. Computed on request; no background job.
- [ ] **Next up:** after a merge, the highest-fit unclaimed issue in the **same repo** at the same or
      next tier.
- [ ] **Starter path:** if `totalPoints < 100`, show the starter repos first.

### 11.6 Client pages
- [ ] `/dashboard` — level badge + progress bar, points, weekly goal, streak heatmap, Top 3,
      Next up, GSoC beginner meter (§13.4).
- [ ] `/explore`
  - Top bar: fetch filters (languages, min stars, topics) + **Search** + **Refresh now**.
  - Sidebar: view filters (§11.2) + sort dropdown (§11.3).
  - **All filters and the sort are kept in the URL query string**; saved presets in localStorage
    (wrap in try/catch).
  - While a fetch is PENDING/RUNNING: show stale results if `hasStale`, plus a "Fetching fresh
    results…" banner; poll the status every 2s with TanStack Query.
- [ ] **`IssueCard`:**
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
- [ ] **`DocsPanel`** (side drawer): repo CONTRIBUTING → repo `docs/` folder (if any) → official docs for
      the top 3 languages → detected tech docs.
- [ ] `/tracker` — kanban by claim state; merged PRs show the points breakdown and an editable resume
      bullet.
- [ ] `/learn` — learning resources by tag, programs, templates (§12.3).
- [ ] `/settings` — preferred languages, weekly goal.

**Acceptance:** changing any view filter makes **zero** GitHub calls (Supertest + MSW hit count);
filters survive a page reload via the URL; component tests for IssueCard states (normal, locked,
stale, warning).

---

## 12. Phase 5 — Help + learning hub (Day 14)

- [ ] **12.1** `GET /api/repos/:id/docs` → ordered links: CONTRIBUTING, repo docs folder, language
      docs (top 3 by bytes), tech docs (from `detectedTech`).
- [ ] **12.2** `GET /api/resources` → `{ learning, programs, templates }`.
- [ ] **12.3 Templates** (copy-to-clipboard; the app never posts them):
  - **Asking to work on an issue:**
    > Hi! I'd like to work on this. My plan: {1–2 line approach}. Is that OK, and is there anything
    > I should know before starting?
  - **PR description:**
    > **What:** {change} · **Why:** Fixes #{n} · **How tested:** {steps/tests} · **Notes:** {anything
    > reviewers should know}
  - **Polite follow-up (after 7 days):**
    > Hi, gently checking in on this when you have time. Happy to make any changes needed.
- [ ] **12.4** A link-check script, `npm run check-links`, that requests every URL in the config
      files and reports anything that isn't 2xx/3xx. It isn't part of `npm test` or CI.

**Acceptance:** a repo with `package.json` containing `express` + `mongoose` shows CONTRIBUTING →
JavaScript/TypeScript docs → Express docs → MongoDB docs.

---

## 13. Phase 6 — Tracker, PR sync, CV export, deploy (Days 15–17)

### 13.1 Claims
- [ ] `POST /api/claims { issueId }`: reject locked/assigned issues; lock the points (§10.2).
- [ ] `PATCH /api/claims/:id { state }`: manual moves for WATCHING → COMMENTED → ASSIGNED.

### 13.2 PR sync (`POST /api/prs/sync`, also run on startup)
- [ ] **Two sources, merged and deduped by `(repoFullName, number)`:**
  1. *New/changed PRs:* `is:pr author:{login} -user:{login} updated:>{lastPrSyncAt − 1 day}`
     (all time on the first sync). Use `updated:`, **not** `created:` — a PR opened weeks ago and
     merged today must still be picked up.
  2. *Known open PRs:* every stored `PullRequest` of this user with `state: 'OPEN'` (or a claim in
     `PR_OPEN` / `CHANGES_REQUESTED`) is re-fetched with `getPull`, so merges/closures are
     detected even if the search misses them.
  Then `getPull` + `listPullFiles` for each. Set `lastPrSyncAt` only after the run succeeds.
- [ ] Link a PR to a claim if its body references the claimed issue
      (`/(close[sd]?|fix(e[sd])?|resolve[sd]?) #(\d+)/i`, or the issue URL), or the issue's timeline
      shows the PR.
- [ ] Update claim states: PR_OPEN / CHANGES_REQUESTED (latest review state) / MERGED / CLOSED.
- [ ] The first time `mergedAt` is set → `calculatePoints` → award using the atomic, idempotent
      procedure in §10.5 → recompute `user.level`. Never award the same PR twice.
- [ ] Tests: (a) a PR created 30 days before `lastPrSyncAt` and merged after it is awarded on the
      next sync; (b) running sync twice (or concurrently) credits points once.
- [ ] `POST /api/prs/claim { commitUrl, issueId? }`: for rebase/cherry-pick merges. Check that the commit
      exists on the default branch and its author matches the user; save with `verified: false` and
      show an "unverified" chip.

### 13.3 CV export
- [ ] Prefilled resume bullet per merged PR:
      `Contributed {short change} to {repo} ({stars}★); merged in PR #{n}.` (editable).
- [ ] `GET /api/export/resume.tex` (LaTeX `\item` list with links) and `GET /api/export/resume.md`.

### 13.4 GSoC beginner meter
- [ ] Count PRs + issues the user opened in repos they don't own:
      `is:pr author:{login} -user:{login}` and `is:issue author:{login} -user:{login}`.
- [ ] Show `N / 10`: green under 7, amber 7–9, red 10+, with the note: "GSoC counts people with fewer
      than ~10 open-source PRs/issues as beginners. Check the official FAQ before relying on this."

### 13.5 Progress widgets
- [ ] Streak heatmap from `mergedAt` dates; weekly goal (merged this week vs `weeklyGoal`).

### 13.6 Deploy
- [ ] One Node service (Render / Railway / Fly.io; check current pricing) running
      `npm run build && npm start` with the built client; MongoDB Atlas free cluster.
- [ ] Set production env vars (`GITHUB_TOKEN`, `MONGODB_URI`, `APP_PASSWORD`).
- [ ] README: what it is, screenshots/GIF, a simple architecture diagram, how scoring works, how to run
      locally, how it's tested.

**Acceptance:** a real merged PR shows up after sync with the right points and breakdown;
production loads behind the password.

---

## 14. Out of scope (do NOT build)

- ❌ Anything that writes to GitHub: comments, PRs, assigning, starring.
- ❌ LLM-generated PRs, comments or code suggestions.
- ❌ Social features, leaderboards, teams, public profiles.
- ❌ Docker, microservices, job queues, Redis, GraphQL server.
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

---

## 16. Testing summary

| Layer | What | Tools |
|---|---|---|
| Unit | normalizeLabels, complexity, mapLevel, health, calculatePoints, fit, levels | Vitest (`test.each` tables) |
| API + DB | routes, search cache behaviour (incl. concurrent + stuck jobs), zero GitHub calls on view-filter changes, PR sync idempotency + late-merge pickup, `Secure` cookie behind proxy | Vitest + Supertest + mongodb-memory-server + MSW |
| GitHub client | rate-limit handling, pagination, `link` header parsing | Vitest + MSW |
| Client | IssueCard states, filters ↔ URL sync | Vitest + React Testing Library |
| Calibration (manual) | classifier level/tier distribution on ~200 real issues | `npm run calibrate` |
| Links (manual) | every external URL resolves | `npm run check-links` |

Aim for ≥ 80% coverage on `classify/` and `scoring/`.

---

## 17. Definition of done

- [ ] All phase acceptance criteria pass; CI green.
- [ ] Deployed with a public URL.
- [ ] README with screenshots, architecture and the scoring explanation.
- [ ] **Then stop building features and go make the first PR.** 🎯
