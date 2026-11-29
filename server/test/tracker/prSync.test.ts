import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type request from 'supertest';
import { Types } from 'mongoose';
import { setupServer } from 'msw/node';
import { Claim } from '../../src/models/Claim.js';
import { Issue } from '../../src/models/Issue.js';
import { PullRequest } from '../../src/models/PullRequest.js';
import { Repo } from '../../src/models/Repo.js';
import { User } from '../../src/models/User.js';
import { UsageCounter } from '../../src/models/UsageCounter.js';
import { defaultResumeBullet, isDocsOnlyChange, referencedIssues, resumeChange, reviewStateOf } from '../../src/tracker/prSync.js';
import { latexEscape, toLatex, toMarkdown } from '../../src/tracker/export.js';
import { meterColour, progressStats } from '../../src/tracker/progress.js';
import { ORIGIN, mockGitHubSignIn, onUnhandled, signIn, startDb, testApp } from '../helpers.js';
import { fakePulls, type FakePull } from '../fixtures/fakePulls.js';
import { issueDoc } from '../fixtures/seed.js';

// ---------------------------------------------------------------- pure helpers
describe('referencedIssues', () => {
  it.each([
    ['Fixes #12', [{ repo: 'a/b', number: 12 }]],
    ['closes other/repo#7 and resolved #3', [{ repo: 'other/repo', number: 7 }, { repo: 'a/b', number: 3 }]],
    ['See https://github.com/x/y/issues/99 for context', [{ repo: 'x/y', number: 99 }]],
    ['Related to #5 (no closing keyword)', []],
    ['FIX: #8', [{ repo: 'a/b', number: 8 }]],
  ])('%j', (body, refs) => {
    expect(referencedIssues(body, 'a/b')).toEqual(refs);
  });
});

describe('small helpers', () => {
  it('docs-only = every changed file is documentation', () => {
    expect(isDocsOnlyChange([{ filename: 'README.md' }, { filename: 'docs/guide/setup.txt' }])).toBe(true);
    expect(isDocsOnlyChange([{ filename: 'README.md' }, { filename: 'src/a.ts' }])).toBe(false);
    expect(isDocsOnlyChange([])).toBe(false);
  });
  it('review state: the latest decision per reviewer counts', () => {
    expect(reviewStateOf([{ state: 'CHANGES_REQUESTED', user: { login: 'm' }, submitted_at: '1' }, { state: 'APPROVED', user: { login: 'm' }, submitted_at: '2' }])).toBe('APPROVED');
    expect(reviewStateOf([{ state: 'APPROVED', user: { login: 'a' }, submitted_at: '1' }, { state: 'CHANGES_REQUESTED', user: { login: 'b' }, submitted_at: '2' }])).toBe('CHANGES_REQUESTED');
    expect(reviewStateOf([{ state: 'COMMENTED', user: { login: 'a' }, submitted_at: '1' }])).toBeNull();
  });
  it('resume bullet and exports', () => {
    expect(defaultResumeBullet('Fix the date parser.', 'acme/app', 12345, 42)).toBe('Contributed fix the date parser to acme/app (12,345★); merged in PR #42.');
    expect(resumeChange('SOML: Make `instant` greedy')).toBe('make `instant` greedy'); // "SOML:" is a prefix
    expect(resumeChange('Add SOML support')).toBe('add SOML support');
    expect(resumeChange('docs: add SOML language support')).toBe('add SOML language support');
    expect(resumeChange('fix(parser)!: handle empty input')).toBe('handle empty input');
    expect(resumeChange('README typo')).toBe('README typo'); // acronym stays
    const entries = [{ bullet: 'Did 100% of the #1 fix_stuff', url: 'https://github.com/a/b/pull/1', label: 'PR #1', verified: true }];
    expect(toMarkdown(entries)).toContain('- Did 100% of the #1 fix_stuff ([PR #1](https://github.com/a/b/pull/1))');
    expect(latexEscape('100% #1 a_b & {x}')).toBe('100\\% \\#1 a\\_b \\& \\{x\\}');
    expect(toLatex(entries)).toContain('\\item Did 100\\% of the \\#1 fix\\_stuff \\href{https://github.com/a/b/pull/1}{PR \\#1}');
  });
  it('GSoC meter colours', () => {
    expect([0, 6, 7, 9, 10, 25].map(meterColour)).toEqual(['green', 'green', 'amber', 'amber', 'red', 'red']);
  });
});

// ---------------------------------------------------------------- API
const server = setupServer();
let stopDb: () => Promise<void>;
beforeAll(async () => {
  server.listen({ onUnhandledRequest: onUnhandled });
  stopDb = await startDb();
});
afterEach(() => server.resetHandlers());
afterAll(async () => {
  server.close();
  await stopDb();
});
beforeEach(() => Promise.all([User.deleteMany({}), PullRequest.deleteMany({}), Claim.deleteMany({}), Issue.deleteMany({}), UsageCounter.deleteMany({}), Repo.deleteMany({})]));

const LOGIN = 'alice';
const now = () => new Date().toISOString();
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

async function setup(pulls: FakePull[], opts: { commits?: Parameters<typeof fakePulls>[0]['commits']; issuesOpened?: number; autoSync?: boolean; adminRepos?: string[] } = {}) {
  const fake = fakePulls({ pulls, commits: opts.commits, issuesOpened: opts.issuesOpened, login: LOGIN, adminRepos: opts.adminRepos });
  const { app } = testApp({}, undefined, { autoSyncOnSignIn: opts.autoSync ?? false });
  server.use(...fake.handlers);
  const agent = await signIn(app, server, { id: 101, login: LOGIN });
  return { agent, fake, app };
}
const sync = (agent: request.Agent) => agent.post('/api/prs/sync').set('Origin', ORIGIN);
const me = () => User.findOne({ githubId: 101 }).lean();

describe('PR sync', () => {
  it('first sync looks at all time, awards merged PRs and remembers open ones', async () => {
    const { agent, fake } = await setup([
      { repo: 'acme/app', number: 1, title: 'Fix the parser', mergedAt: daysAgo(2), updatedAt: daysAgo(2), stars: 1000 },
      { repo: 'acme/app', number: 2, title: 'Add a flag', state: 'open', updatedAt: daysAgo(1) },
    ]);
    const res = await sync(agent);
    expect(res.status).toBe(200);
    expect(fake.searches[0]).toBe(`is:pr author:${LOGIN} -user:${LOGIN}`); // no updated: on the first sync
    expect(res.body).toMatchObject({ checked: 2, merged: [{ repo: 'acme/app', number: 1, points: 10 + 25 }] }); // L1 EASY fallback + first in org
    const merged = await PullRequest.findOne({ number: 1 }).lean();
    expect(merged).toMatchObject({ state: 'MERGED', pointsAwarded: 35, unclassified: true, resumeBullet: 'Contributed fix the parser to acme/app (1,000★); merged in PR #1.' });
    expect((await PullRequest.findOne({ number: 2 }).lean())?.state).toBe('OPEN');
    expect(await me()).toMatchObject({ totalPoints: 35, lastPrSyncAt: expect.any(Date) });
  });

  it('a PR merged by its own author is tracked but scores 0 (nobody else accepted it)', async () => {
    const { agent } = await setup([
      { repo: 'my-org/app', number: 3, title: 'Merged it myself', mergedAt: daysAgo(1), updatedAt: daysAgo(1), mergedBy: LOGIN, stars: 8000 },
      { repo: 'acme/app', number: 4, title: 'Merged by a maintainer', mergedAt: daysAgo(1), updatedAt: daysAgo(1), mergedBy: 'maintainer' },
    ]);
    const res = await sync(agent);
    expect(res.status).toBe(200);
    const self = await PullRequest.findOne({ number: 3 }).lean();
    expect(self).toMatchObject({ state: 'MERGED', selfMerged: true, pointsAwarded: 0, awardedAt: expect.any(Date) });
    expect(self?.pointsBreakdown?.capsApplied).toEqual(['SELF_MERGED']);
    const other = await PullRequest.findOne({ number: 4 }).lean();
    expect(other).toMatchObject({ selfMerged: false });
    expect(other?.pointsAwarded).toBeGreaterThan(0);
    expect((await me())?.totalPoints).toBe(other?.pointsAwarded); // only the real merge counts
  });

  it('picks up a PR created long before the last sync but merged after it (plan test a)', async () => {
    const pulls: FakePull[] = [{ repo: 'acme/app', number: 7, title: 'Old PR', state: 'open', updatedAt: daysAgo(40) }];
    const { agent, fake } = await setup(pulls);
    await sync(agent); // stores #7 as OPEN
    await User.updateOne({ githubId: 101 }, { $set: { lastPrSyncAt: new Date(Date.now() - 10 * 86_400_000) } });
    pulls[0].mergedAt = daysAgo(1);
    pulls[0].updatedAt = daysAgo(1);
    const res = await sync(agent);
    expect(fake.searches.at(-1)).toMatch(/updated:>\d{4}-\d{2}-\d{2}$/);
    expect(res.body.merged.map((m: { number: number }) => m.number)).toEqual([7]);
  });

  it('re-fetches known open PRs even when the search misses them', async () => {
    const pulls: FakePull[] = [{ repo: 'acme/app', number: 8, title: 'Quiet PR', state: 'open', updatedAt: daysAgo(40) }];
    const { agent } = await setup(pulls);
    await sync(agent);
    await User.updateOne({ githubId: 101 }, { $set: { lastPrSyncAt: new Date() } });
    pulls[0].mergedAt = daysAgo(0); // merged, but updatedAt stays old so the search won't return it
    expect((await sync(agent)).body.merged.map((m: { number: number }) => m.number)).toEqual([8]);
  });

  it('credits points once, even when syncing twice at the same time (plan test b)', async () => {
    const { agent } = await setup([{ repo: 'acme/app', number: 1, title: 'Fix', mergedAt: daysAgo(1), updatedAt: daysAgo(1) }]);
    await User.updateOne({ githubId: 101 }, { $set: { plan: 'pro' } });
    const [a, b] = await Promise.all([sync(agent), sync(agent)]);
    expect(a.body.merged.length + b.body.merged.length).toBe(1);
    await sync(agent);
    expect((await me())?.totalPoints).toBe(35);
    expect(await PullRequest.countDocuments()).toBe(1);
  });

  it('links PRs to claims and moves them along: PR open → changes requested → merged, with the locked points', async () => {
    const pulls: FakePull[] = [{ repo: 'acme/app', number: 20, title: 'Fix crash', body: 'This fixes #5.\n\nFixes #5', state: 'open', updatedAt: now() }];
    const { agent } = await setup(pulls);
    await User.updateOne({ githubId: 101 }, { $set: { level: 3 } });
    const issue = await Issue.create(issueDoc({ level: 3, tier: 'MEDIUM', basePoints: 80, repo: { fullName: 'acme/app', stars: 8000 } }));
    await Issue.updateOne({ _id: issue._id }, { $set: { number: 5 } });
    const claim = await agent.post('/api/claims').set('Origin', ORIGIN).send({ issueId: String(issue._id) });
    const claimState = async () => (await Claim.findById(claim.body.id))?.state;

    await sync(agent);
    expect(await claimState()).toBe('PR_OPEN');

    pulls[0].reviews = [{ state: 'CHANGES_REQUESTED', user: 'maintainer', at: now() }];
    await User.updateOne({ githubId: 101 }, { $set: { plan: 'pro' } });
    await sync(agent);
    expect(await claimState()).toBe('CHANGES_REQUESTED');

    pulls[0].mergedAt = now();
    pulls[0].updatedAt = now();
    pulls[0].stars = 8000;
    const res = await sync(agent);
    expect(await claimState()).toBe('MERGED');
    expect(res.body.merged[0].points).toBe(80 * 1.5 + 25); // claim's locked L3 MEDIUM, 8k stars, first in org
    const tracker = (await agent.get('/api/claims')).body.claims[0];
    expect(tracker.pr).toMatchObject({ number: 20, pointsAwarded: 145, awarded: true });
  });

  it('a closed, unmerged PR closes the claim and earns nothing', async () => {
    const { agent } = await setup([{ repo: 'acme/app', number: 21, title: 'Nope', body: 'Fixes #6', state: 'closed', updatedAt: now() }]);
    const issue = await Issue.create(issueDoc({ level: 1, tier: 'EASY', repo: { fullName: 'acme/app' } }));
    await Issue.updateOne({ _id: issue._id }, { $set: { number: 6 } });
    const claim = await agent.post('/api/claims').set('Origin', ORIGIN).send({ issueId: String(issue._id) });
    await sync(agent);
    expect((await Claim.findById(claim.body.id))?.state).toBe('CLOSED');
    expect((await me())?.totalPoints).toBe(0);
  });

  it('uses the classification of a known issue the PR closes when there is no claim', async () => {
    const { agent } = await setup([{ repo: 'acme/app', number: 22, title: 'Fix', body: 'Closes #9', mergedAt: now(), updatedAt: now(), stars: 1000 }]);
    // Stored with different capitalisation: the lookup must ignore case
    const repo = await Repo.create({ nodeId: 'R_acme', fullName: 'Acme/App', owner: 'Acme' });
    const issue = await Issue.create(issueDoc({ level: 1, tier: 'HARD', basePoints: 40, repoId: repo._id, repo: { fullName: 'Acme/App' } }));
    await Issue.updateOne({ _id: issue._id }, { $set: { number: 9 } });
    const res = await sync(agent);
    expect(res.body.merged[0].points).toBe(40 + 25);
    expect((await PullRequest.findOne({ number: 22 }).lean())?.unclassified).toBeFalsy();
  });

  it('docs-only PRs stop scoring above Level 2', async () => {
    const { agent } = await setup([{ repo: 'acme/app', number: 23, title: 'Docs', files: ['README.md', 'docs/a.md'], mergedAt: now(), updatedAt: now() }]);
    await User.updateOne({ githubId: 101 }, { $set: { level: 3 } });
    const res = await sync(agent);
    expect(res.body.merged[0].points).toBe(0);
    expect((await PullRequest.findOne({ number: 23 }).lean())?.pointsBreakdown?.capsApplied).toEqual(['DOCS_ONLY_ABOVE_LEVEL_2']);
  });

  it('manual syncs use the daily quota (Free: 3)', async () => {
    const { agent } = await setup([]);
    for (let i = 0; i < 3; i++) expect((await sync(agent)).status).toBe(200);
    const fourth = await sync(agent);
    expect(fourth.status).toBe(429);
    expect(fourth.body).toMatchObject({ code: 'QUOTA_EXCEEDED', feature: 'prSyncs' });
  });

  it('syncs automatically after sign-in (free) when the last sync is old', async () => {
    const fake = fakePulls({ pulls: [{ repo: 'acme/app', number: 30, title: 'Auto', mergedAt: now(), updatedAt: now() }], login: LOGIN });
    const { app } = testApp({}, undefined, { autoSyncOnSignIn: true });
    server.use(...fake.handlers);
    await signIn(app, server, { id: 101, login: LOGIN });
    // The sync runs in the background after the redirect: wait for the user's total to be updated
    for (let i = 0; i < 150 && !(await me())?.totalPoints; i++) await new Promise((r) => setTimeout(r, 20));
    expect((await me())?.totalPoints).toBe(35);
    expect(await UsageCounter.countDocuments()).toBe(0); // not charged
    mockGitHubSignIn(server, { id: 101, login: LOGIN });
  });
});

describe('PR list and edits', () => {
  it('lists PRs with breakdowns; lets the user edit the bullet and pick the tier of an unclassified PR once', async () => {
    const { agent } = await setup([{ repo: 'acme/app', number: 1, title: 'Fix', mergedAt: daysAgo(1), updatedAt: daysAgo(1) }]);
    await sync(agent);
    const [pr] = (await agent.get('/api/prs')).body.prs;
    expect(pr).toMatchObject({ number: 1, state: 'MERGED', pointsAwarded: 35, unclassified: true, tierChosen: false, verified: true, pointsBreakdown: { base: 10 } });

    const edit = (body: object) => agent.patch(`/api/prs/${pr.id}`).set('Origin', ORIGIN).send(body);
    expect((await edit({ resumeBullet: 'Fixed a crash in the CLI.' })).body.resumeBullet).toBe('Fixed a crash in the CLI.');
    const chosen = await edit({ tier: 'HARD' });
    expect(chosen.body).toMatchObject({ pointsAwarded: 40 + 25, tierChosen: true }); // L1 HARD = 40
    expect((await me())?.totalPoints).toBe(65);
    expect((await edit({ tier: 'EASY' })).status).toBe(409);
    expect((await edit({ points: 9999 })).status).toBe(400);
  });

  it("another user's PR is not found", async () => {
    const { agent } = await setup([]);
    const other = await PullRequest.create({ userId: new Types.ObjectId(), repoFullName: 'x/y', number: 1, url: 'u', title: 't', state: 'MERGED' });
    expect((await agent.patch(`/api/prs/${other._id}`).set('Origin', ORIGIN).send({ resumeBullet: 'mine now' })).status).toBe(404);
  });
});

describe('commit claims (rebase / cherry-pick merges)', () => {
  const commits = [
    { repo: 'acme/app', sha: 'abcdef1234567890abcdef1234567890abcdef12', author: LOGIN, message: 'Fix typo in docs\n\nlong text', onDefaultBranch: true },
    { repo: 'acme/app', sha: '1111111234567890abcdef1234567890abcdef12', author: 'someone-else', message: 'Not mine', onDefaultBranch: true },
    { repo: 'acme/app', sha: '2222222234567890abcdef1234567890abcdef12', author: LOGIN, message: 'Not merged', onDefaultBranch: false },
  ];
  const claimCommit = (agent: request.Agent, commitUrl: string) => agent.post('/api/prs/claim').set('Origin', ORIGIN).send({ commitUrl });

  it('scores a commit on the default branch that you authored, marked unverified', async () => {
    const { agent } = await setup([], { commits });
    const res = await claimCommit(agent, 'https://github.com/acme/app/commit/abcdef1234567890abcdef1234567890abcdef12');
    expect(res.status).toBe(201);
    expect(res.body.award).toMatchObject({ awarded: true, points: 35 });
    const [pr] = (await agent.get('/api/prs')).body.prs;
    expect(pr).toMatchObject({ verified: false, commitSha: 'abcdef1234567890abcdef1234567890abcdef12', title: 'Fix typo in docs', state: 'MERGED' });
    expect((await claimCommit(agent, 'https://github.com/acme/app/commit/abcdef1234567890abcdef1234567890abcdef12')).body.code).toBe('ALREADY_CLAIMED');
  });

  it.each([
    ['your own repo', `${LOGIN}/tool`, undefined],
    ['a repo you administer (e.g. your own organisation)', 'my-org/app', ['my-org/app']],
  ])("rejects a commit in %s: nobody else accepted the work", async (_name, repo, adminRepos) => {
    const sha = '3333333234567890abcdef1234567890abcdef12'
    const { agent } = await setup([], { commits: [{ repo, sha, author: LOGIN, message: 'Pushed it myself', onDefaultBranch: true }], adminRepos })
    const res = await claimCommit(agent, `https://github.com/${repo}/commit/${sha}`)
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('OWN_REPO')
    expect(await PullRequest.countDocuments({})).toBe(0) // nothing recorded, nothing awarded
  })

  it.each([
    ['not a commit link', 'https://github.com/acme/app/pull/3', 400, 'INVALID_URL'],
    ["someone else's commit", 'https://github.com/acme/app/commit/1111111234567890abcdef1234567890abcdef12', 403, 'NOT_YOUR_COMMIT'],
    ['a commit not on the default branch', 'https://github.com/acme/app/commit/2222222234567890abcdef1234567890abcdef12', 409, 'NOT_ON_DEFAULT_BRANCH'],
    ['an unknown commit', 'https://github.com/acme/app/commit/9999999', 404, 'COMMIT_NOT_FOUND'],
  ])('rejects %s', async (_name, url, status, code) => {
    const { agent } = await setup([], { commits });
    const res = await claimCommit(agent, url);
    expect(res.status).toBe(status);
    expect(res.body.code).toBe(code);
  });
});

describe('resume export', () => {
  it('Markdown and LaTeX for everyone (own PRs only)', async () => {
    const { agent } = await setup([{ repo: 'acme/app', number: 1, title: 'Fix the parser', mergedAt: daysAgo(1), updatedAt: daysAgo(1) }]);
    await sync(agent);
    await PullRequest.create({ userId: new Types.ObjectId(), repoFullName: 'secret/repo', number: 2, url: 'u', title: 'Not yours', state: 'MERGED', mergedAt: new Date() });
    const md = await agent.get('/api/export/resume.md');
    expect(md.headers['content-type']).toMatch(/text\/markdown/);
    expect(md.headers['content-disposition']).toContain('openxp-resume.md');
    expect(md.text).toContain('Contributed fix the parser to acme/app');
    expect(md.text).not.toContain('secret/repo');
    // LaTeX is free too: no plan change needed
    const tex = await agent.get('/api/export/resume.tex');
    expect(tex.status).toBe(200);
    expect(tex.text).not.toContain('secret/repo');
    expect(tex.text).toContain('\\begin{itemize}');
    expect(tex.text).toContain('\\href{https://github.com/acme/app/pull/1}{PR \\#1}');
    expect((await agent.get('/api/export/resume.pdf')).status).toBe(404);
  });
});

describe('GSoC meter', () => {
  it('counts PRs + issues opened elsewhere, caches 24h, and refreshes within the quota', async () => {
    const { agent, fake } = await setup([{ repo: 'a/b', number: 1, title: 'x', state: 'open', updatedAt: now() }], { issuesOpened: 6 });
    const first = await agent.get('/api/gsoc-meter');
    expect(first.body).toMatchObject({ count: 1 + 6, threshold: 10, colour: 'amber', stale: false, note: expect.stringContaining('official FAQ') });
    const calls = fake.calls();
    expect((await agent.get('/api/gsoc-meter')).body.count).toBe(7);
    expect(fake.calls()).toBe(calls); // cached
    const refresh = await agent.get('/api/gsoc-meter?refresh=true'); // cache is fresh → no refresh needed
    expect(refresh.body.count).toBe(7);
    await User.updateOne({ githubId: 101 }, { $set: { 'gsocCache.fetchedAt': new Date(Date.now() - 2 * 86_400_000) } });
    const outOfQuota = await agent.get('/api/gsoc-meter?refresh=true'); // Free: 1 refresh/day, already used
    expect(outOfQuota.body).toMatchObject({ count: 7, stale: true, quotaExceeded: true });
  });
});

describe('progress', () => {
  it('builds a year heatmap and streaks from merge dates', async () => {
    const userId = new Types.ObjectId();
    const at = (d: number) => new Date(Date.now() - d * 86_400_000);
    let n = 0;
    for (const d of [0, 1, 2, 9, 30]) await PullRequest.create({ userId, repoFullName: 'a/b', number: ++n, url: 'u', title: 't', state: 'MERGED', mergedAt: at(d), pointsAwarded: 10 });
    const p = await progressStats(userId);
    expect(p.heatmap).toHaveLength(365);
    expect(p.heatmap.at(-1)).toMatchObject({ date: new Date().toISOString().slice(0, 10), count: 1, points: 10 });
    expect(p.dayStreak).toBe(3);
    expect(p.weekStreak).toBeGreaterThanOrEqual(1);
    expect(p.mergedThisYear).toBe(5);
  });
});
