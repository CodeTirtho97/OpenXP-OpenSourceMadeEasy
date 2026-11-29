import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type request from 'supertest';
import { Types } from 'mongoose';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { FetchCache } from '../../src/models/FetchCache.js';
import { Issue } from '../../src/models/Issue.js';
import { Repo } from '../../src/models/Repo.js';
import { User } from '../../src/models/User.js';
import { ORIGIN, onUnhandled, signIn, startDb, testApp } from '../helpers.js';

const server = setupServer();
let stopDb: () => Promise<void>;
let githubCalls = 0;
beforeAll(async () => {
  server.listen({ onUnhandledRequest: onUnhandled });
  stopDb = await startDb();
});
afterEach(() => server.resetHandlers());
afterAll(async () => {
  server.close();
  await stopDb();
});

const KEY = 'lang=java|minStars=100|topics=';
const repoId = new Types.ObjectId();
const NOW = Date.now();
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000);
let n = 0;

interface Seed {
  title?: string;
  level: number;
  tier?: 'EASY' | 'MEDIUM' | 'HARD';
  basePoints?: number;
  labels?: string[];
  comments?: number;
  claims?: number;
  prs?: number;
  assigned?: boolean;
  ageDays?: number;
  repo?: Record<string, unknown>;
}
function seedIssue(s: Seed) {
  n++;
  return {
    nodeId: `I_${n}`,
    repoId,
    number: n,
    title: s.title ?? `Issue ${n}`,
    url: `https://github.com/acme/app/issues/${n}`,
    state: 'open',
    labels: s.labels ?? ['bug'],
    level: s.level,
    tier: s.tier ?? 'MEDIUM',
    basePoints: s.basePoints ?? 40,
    commentsCount: s.comments ?? 0,
    claimComments: s.claims ?? 0,
    linkedPrAttempts: s.prs ?? 0,
    isAssigned: s.assigned ?? false,
    createdAtGh: daysAgo(s.ageDays ?? n),
    lastCheckedAt: new Date(),
    repo: {
      fullName: 'acme/app',
      owner: 'acme',
      stars: 1000,
      forks: 10,
      license: 'MIT',
      primaryLanguage: 'Java',
      topLanguages: ['Java'],
      detectedTech: ['spring'],
      pushedAt: daysAgo(2),
      health: 80,
      mergeRate: 0.7,
      medianReplyHours: 24,
      hasContributing: true,
      hasCoc: true,
      hasCi: true,
      aiPolicy: 'NONE',
      isPractice: false,
      ...s.repo,
    },
  };
}

let agent: request.Agent;
beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Issue.deleteMany({}), FetchCache.deleteMany({})]);
  await FetchCache.create({ searchKey: KEY, status: 'DONE', fetchedAt: new Date(), repoIds: [repoId], filters: { languages: ['java'], minStars: 100, topics: [] } });
  githubCalls = 0;
  const { app } = testApp();
  agent = await signIn(app, server, { id: 101, login: 'alice' });
  // From here on, any call to GitHub is a bug: the feed must only read MongoDB
  server.use(
    http.all('https://api.github.com/*', () => {
      githubCalls++;
      return HttpResponse.json({ message: 'unexpected' }, { status: 500 });
    }),
  );
});

const setLevel = (level: number, extra: Record<string, unknown> = {}) => User.updateOne({ githubId: 101 }, { $set: { level, ...extra } });
const feed = async (q = '') => {
  const res = await agent.get(`/api/issues?searchKey=${encodeURIComponent(KEY)}${q ? `&${q}` : ''}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body;
};
const titles = (body: { issues: { title: string }[] }) => body.issues.map((i) => i.title);
const levelsTiers = (body: { issues: { level: number; tier: string }[] }) => body.issues.map((i) => `${i.level}${i.tier[0]}`).sort();

describe('level gating', () => {
  beforeEach(async () => {
    await Issue.insertMany([
      seedIssue({ level: 2, tier: 'HARD' }),
      seedIssue({ level: 3, tier: 'EASY' }),
      seedIssue({ level: 3, tier: 'MEDIUM' }),
      seedIssue({ level: 3, tier: 'HARD' }),
      seedIssue({ level: 4, tier: 'EASY', basePoints: 100 }),
      seedIssue({ level: 4, tier: 'MEDIUM' }),
      seedIssue({ level: 5, tier: 'EASY' }),
      seedIssue({ level: 1, tier: 'EASY', labels: ['docs'] }),
    ]);
  });

  it('shows your level plus the next level’s EASY issues, locked until you reach it', async () => {
    await setLevel(3);
    const body = await feed();
    expect(levelsTiers(body)).toEqual(['3E', '3H', '3M', '4E']);
    const locked = body.issues.find((i: { level: number }) => i.level === 4);
    expect(locked).toMatchObject({ locked: true, unlocksAt: 700 });
    expect(body.issues.filter((i: { locked: boolean }) => i.locked)).toHaveLength(1);
    expect(githubCalls).toBe(0);
  });

  it('each issue carries what the card shows about its repo (description, contributors, open issues, topics)', async () => {
    await Repo.create({ _id: repoId, nodeId: 'R_1', fullName: 'acme/app', fullNameLower: 'acme/app', owner: 'acme', description: 'A tiny app', contributorsCount: 42, openIssuesCount: 7, topics: ['cli'] });
    await Issue.insertMany([seedIssue({ level: 2, tier: 'EASY' })]);
    const body = await feed();
    const issue = body.issues.find((i: { level: number }) => i.level === 2);
    expect(issue.repo.about).toMatchObject({ description: 'A tiny app', contributorsCount: 42, openIssuesCount: 7, topics: ['cli'] });
    await Repo.deleteMany({});
  });

  it('Level-1 users get Level 2 EASY issues unlocked', async () => {
    await Issue.insertMany([seedIssue({ level: 2, tier: 'EASY' })]);
    const body = await feed();
    expect(levelsTiers(body)).toEqual(['1E', '2E']);
    expect(body.issues.every((i: { locked: boolean }) => !i.locked)).toBe(true);
  });

  it('showEasier adds lower levels at 50% points', async () => {
    await setLevel(3);
    const body = await feed('showEasier=true');
    expect(levelsTiers(body)).toEqual(['1E', '2H', '3E', '3H', '3M', '4E']);
    const easier = body.issues.find((i: { level: number }) => i.level === 2);
    expect(easier).toMatchObject({ belowLevel: true, basePoints: 40, effectivePoints: 20 });
  });
});

describe('default exclusions and toggles', () => {
  beforeEach(async () => {
    await setLevel(3);
    await Issue.insertMany([
      seedIssue({ level: 3 }),
      seedIssue({ level: 3, assigned: true }),
      seedIssue({ level: 3, prs: 1 }),
      seedIssue({ level: 3, repo: { health: 20 } }),
      seedIssue({ level: 3, repo: { health: null } }), // unknown health is kept
    ]);
  });
  it('hides assigned issues, issues with open PRs and low-health repos by default', async () => {
    expect((await feed()).total).toBe(2);
  });
  it('each can be switched off', async () => {
    expect((await feed('unassignedNoPr=false')).total).toBe(4);
    expect((await feed('showLowHealth=true')).total).toBe(3);
    expect((await feed('unassignedNoPr=false&showLowHealth=true')).total).toBe(5);
  });
  it('minHealth sets the floor and the feed says how many it hides', async () => {
    const byDefault = await feed();
    expect(byDefault.minHealth).toBe(30);
    expect(byDefault.lowHealthHidden).toBe(1);
    const strict = await feed('minHealth=90'); // health 80 is now too low; unknown health is still kept
    expect(strict.total).toBe(1);
    expect(strict.lowHealthHidden).toBe(2);
    const any = await feed('minHealth=0');
    expect(any.total).toBe(3);
    expect(any.lowHealthHidden).toBe(0);
    expect(any.widenSuggestions).not.toContain('showLowHealth');
  });
});

describe('kinds of work', () => {
  beforeEach(async () => {
    await setLevel(3);
    await Issue.insertMany([
      { ...seedIssue({ level: 3, title: 'Crash on start' }), work: ['bugs'] },
      { ...seedIssue({ level: 3, title: 'Navbar overlaps' }), work: ['ui'] },
      { ...seedIssue({ level: 3, title: 'Translate the docs site' }), work: ['other'] },
      seedIssue({ level: 3, labels: ['bug'], title: 'Old, classified before kinds were stored' }), // no work field
    ]);
  });
  it('filters by stored kind, "other" included, and old issues fall back to their labels', async () => {
    expect(titles(await feed('work=other'))).toEqual(['Translate the docs site']);
    expect((await feed('work=bugs')).total).toBe(2);
    expect(titles(await feed('work=ui'))).toEqual(['Navbar overlaps']);
  });
  it('counts each kind for the filter chips', async () => {
    const work = Object.fromEntries((await feed()).facets.work.map((f: { value: string; count: number }) => [f.value, f.count]));
    expect(work).toMatchObject({ bugs: 2, ui: 1, other: 1 });
  });
});

describe('/api/issues/preview: the funnel while a fetch runs', () => {
  beforeEach(async () => {
    await setLevel(3);
    await Issue.insertMany([
      seedIssue({ level: 3 }),
      seedIssue({ level: 5 }), // not at your level
      seedIssue({ level: 3, prs: 1 }), // taken
      seedIssue({ level: 3, repo: { health: 20 } }), // low health
    ]);
  });
  const preview = async (q = '') => {
    const res = await agent.get(`/api/issues/preview?searchKey=${encodeURIComponent(KEY)}${q}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body;
  };
  const atStep = (step: string) => FetchCache.updateOne({ searchKey: KEY }, { $set: { status: 'RUNNING', step } });

  it('shows nothing until the issues are in', async () => {
    await atStep('issues');
    const body = await preview();
    expect(body.funnel).toEqual({ found: null, healthy: null, open: null, atLevel: null });
    expect(body.repos).toBe(1); // the repo search is done
    expect(body.samples).toEqual([]);
    await atStep('repos');
    expect((await preview()).repos).toBeNull();
  });
  it('fills in each count only once its step has finished: found, still free, at your level, then your health filter', async () => {
    await atStep('details');
    expect((await preview()).funnel).toEqual({ found: 4, open: null, atLevel: null, healthy: null }); // health is scored, not filtered, during the scan
    await atStep('competition');
    expect((await preview()).funnel).toEqual({ found: 4, open: null, atLevel: null, healthy: null });
    await atStep('classify');
    expect((await preview()).funnel).toEqual({ found: 4, open: 3, atLevel: null, healthy: null });
    await FetchCache.updateOne({ searchKey: KEY }, { $set: { status: 'DONE', step: 'done' } });
    const done = await preview();
    expect(done.funnel).toEqual({ found: 4, open: 3, atLevel: 2, healthy: 1 });
    expect(done.samples).toHaveLength(4);
    expect(Object.keys(done.samples[0]).sort()).toEqual(['id', 'labels', 'language', 'number', 'repo', 'title']);
  });
  it('the health filter is the last step, using the chosen floor', async () => {
    await FetchCache.updateOne({ searchKey: KEY }, { $set: { status: 'DONE', step: 'done' } });
    expect((await preview('&minHealth=0')).funnel.healthy).toBe(2);
    expect((await preview('&minHealth=90')).funnel.healthy).toBe(0);
  });
});

describe('view filters', () => {
  beforeEach(async () => {
    await setLevel(3);
    await Issue.insertMany([
      seedIssue({ level: 3, tier: 'EASY', labels: ['good-first-issue'], comments: 0, ageDays: 1, repo: { stars: 50, license: 'MIT', primaryLanguage: 'Java', detectedTech: ['react'] } }),
      seedIssue({ level: 3, tier: 'HARD', labels: ['bug'], comments: 8, ageDays: 40, repo: { stars: 9000, license: 'Apache-2.0', primaryLanguage: 'Kotlin', medianReplyHours: 200, mergeRate: 0.2, aiPolicy: 'MENTIONED', hasContributing: false, pushedAt: daysAgo(60) } }),
      seedIssue({ level: 3, tier: 'MEDIUM', labels: ['docs'], comments: 2, ageDays: 10, repo: { stars: 1000 } }),
    ]);
  });

  it.each([
    ['tiers=EASY', 1],
    ['tiers=EASY,HARD', 2],
    ['labels=bug', 1],
    ['labels=bug,docs', 2],
    ['minStars=100', 2],
    ['maxStars=1000', 2],
    ['licenses=Apache-2.0', 1],
    ['pushedWithinDays=30', 2],
    ['maxReplyHours=48', 2],
    ['minMergeRate=0.5', 2],
    ['maxIssueAgeDays=14', 2],
    ['maxComments=2', 2],
    ['hasContributing=false', 1],
    ['aiPolicy=MENTIONED', 1],
    ['tech=react', 1],
    ['languages=Kotlin', 1],
    ['minPoints=50', 1], // effective points: HARD 40 × 1.5 (9k stars) = 60; others below 50
  ])('%s → %i result(s)', async (q, total) => {
    expect((await feed(q)).total).toBe(total);
  });

  it('combines filters', async () => {
    expect((await feed('tiers=EASY,MEDIUM&maxStars=500')).total).toBe(1);
  });
});

describe('sorting', () => {
  beforeEach(async () => {
    await setLevel(3, { preferredLangs: ['Go'] });
    await Issue.insertMany([
      seedIssue({ title: 'A', level: 3, basePoints: 80, comments: 5, claims: 1, ageDays: 30, repo: { stars: 200, primaryLanguage: 'Java', health: 50, pushedAt: daysAgo(20), medianReplyHours: 100, mergeRate: 0.3 } }),
      seedIssue({ title: 'B', level: 3, basePoints: 80, comments: 0, ageDays: 1, repo: { stars: 9000, primaryLanguage: 'Go', health: 95, pushedAt: daysAgo(1), medianReplyHours: 2, mergeRate: 0.9 } }),
      seedIssue({ title: 'C', level: 3, basePoints: 80, comments: 2, ageDays: 10, repo: { stars: 2000, primaryLanguage: 'Rust', health: 70, pushedAt: daysAgo(5), medianReplyHours: null, mergeRate: null } }),
    ]);
  });
  const first = async (sort: string) => titles(await feed(`sort=${sort}`));

  // A: Java, 200★, busy, slow; B: Go (preferred), 9k★, fresh, fast; C: Rust, 2k★, unknown reply/merge
  it.each([
    ['recommended', ['B', 'C', 'A']],
    ['points', ['C', 'A', 'B']], // ascending: 80 vs 80 first (tie broken by newest: C before A), then 120
    ['newest', ['A', 'C', 'B']], // ascending: oldest first
    ['active', ['A', 'C', 'B']],
    ['reply', ['B', 'A', 'C']], // unknown reply time last
    ['mergeRate', ['A', 'B', 'C']], // unknown merge rate last
    ['competition', ['B', 'C', 'A']],
    ['stars', ['A', 'C', 'B']],
  ])('%s', async (sort, expected) => {
    expect(await first(sort)).toEqual(expected);
  });

  // Ascending is the default; dir=desc flips it; unknown values stay last either way; recommended ignores dir
  it.each([
    ['stars', 'asc', ['A', 'C', 'B']],
    ['stars', 'desc', ['B', 'C', 'A']],
    ['newest', 'asc', ['A', 'C', 'B']],
    ['reply', 'desc', ['A', 'B', 'C']], // slowest replies first, unknown still last
    ['mergeRate', 'asc', ['A', 'B', 'C']],
    ['competition', 'desc', ['A', 'C', 'B']],
    ['recommended', 'asc', ['B', 'C', 'A']],
  ])('%s %s', async (sort, dir, expected) => {
    expect(titles(await feed(`sort=${sort}&dir=${dir}`))).toEqual(expected);
  });

  it('rejects an unknown direction', async () => {
    expect((await agent.get(`/api/issues?searchKey=${encodeURIComponent(KEY)}&sort=stars&dir=sideways`)).status).toBe(400);
  });

  it('each issue carries its fit score and reasons', async () => {
    const top = (await feed()).issues[0];
    expect(top.fit).toBeGreaterThan(0.8);
    expect(top.whyChips).toContain('Go match');
  });
});

describe('pagination, widening and facets', () => {
  it('paginates', async () => {
    await setLevel(3);
    await Issue.insertMany(Array.from({ length: 25 }, () => seedIssue({ level: 3 })));
    const p1 = await feed('size=10');
    const p3 = await feed('size=10&page=3');
    expect(p1).toMatchObject({ total: 25, page: 1, size: 10 });
    expect(p1.issues).toHaveLength(10);
    expect(p3.issues).toHaveLength(5);
    expect(p1.widenSuggestions).toEqual([]);
  });

  it('suggests ways to widen a short list (and never pads it with wrong-level issues)', async () => {
    await setLevel(3);
    await Issue.insertMany([seedIssue({ level: 3, labels: ['bug'] }), seedIssue({ level: 6 })]);
    const body = await feed('labels=bug');
    expect(body.total).toBe(1);
    expect(body.widenSuggestions).toEqual(['clearFilters', 'showEasier', 'showLowHealth', 'minStars', 'languages']);
  });

  it('returns filter options with counts', async () => {
    await setLevel(3);
    await Issue.insertMany([
      seedIssue({ level: 3, labels: ['bug', 'docs'] }),
      seedIssue({ level: 3, labels: ['bug'], repo: { license: 'GPL-3.0', detectedTech: ['react', 'node'], primaryLanguage: 'TypeScript' } }),
    ]);
    const { facets } = await feed();
    expect(facets.labels).toEqual([
      { value: 'bug', count: 2 },
      { value: 'docs', count: 1 },
    ]);
    expect(facets.licenses).toEqual(expect.arrayContaining([{ value: 'MIT', count: 1 }, { value: 'GPL-3.0', count: 1 }]));
    expect(facets.languages.map((f: { value: string }) => f.value).sort()).toEqual(['Java', 'TypeScript']);
    expect(facets.tech.find((f: { value: string }) => f.value === 'react')).toEqual({ value: 'react', count: 1 });
  });

  it('caps scoring at 500 matches and says so', async () => {
    await setLevel(3);
    await Issue.insertMany(Array.from({ length: 510 }, () => seedIssue({ level: 3 })));
    const body = await feed('size=5');
    expect(body).toMatchObject({ total: 500, truncated: true });
  });
});

describe('the card data', () => {
  it('has everything the issue card needs, and no issue body', async () => {
    await setLevel(3);
    await Issue.insertMany([seedIssue({ level: 3, repo: { stars: 8000, contributingUrl: 'https://github.com/acme/app/blob/main/CONTRIBUTING.md' } })]);
    const [card] = (await feed()).issues;
    expect(card).toMatchObject({
      level: 3,
      tier: 'MEDIUM',
      basePoints: 40,
      multiplier: 1.5,
      effectivePoints: 60,
      locked: false,
      repo: { fullName: 'acme/app', url: 'https://github.com/acme/app', stars: 8000, forks: 10, license: 'MIT', hasContributing: true, hasCoc: true, hasCi: true, aiPolicy: 'NONE', contributingUrl: expect.stringContaining('CONTRIBUTING') },
    });
    expect(card).not.toHaveProperty('body');
  });

  it('validates parameters and handles unknown searches', async () => {
    expect((await agent.get(`/api/issues?searchKey=${encodeURIComponent(KEY)}&sort=random`)).status).toBe(400);
    expect((await agent.get('/api/issues')).status).toBe(400);
    expect(await feed().then(() => agent.get('/api/issues?searchKey=nope').then((r) => r.body))).toMatchObject({ total: 0, issues: [] });
  });
});

describe('/api/presets', () => {
  const save = (body: object) => agent.post('/api/presets').set('Origin', ORIGIN).send(body);

  it('is a Pro feature', async () => {
    const res = await save({ name: 'Easy Java', query: 'tiers=EASY' });
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: 'PLAN_LIMIT', feature: 'maxSavedPresets', limit: 0 });
  });

  it('Pro users save, overwrite, list and delete presets up to the limit', async () => {
    await User.updateOne({ githubId: 101 }, { $set: { plan: 'pro' } });
    expect((await save({ name: 'Easy Java', query: 'tiers=EASY' })).body.presets).toEqual([{ name: 'Easy Java', query: 'tiers=EASY' }]);
    expect((await save({ name: 'Easy Java', query: 'tiers=EASY,MEDIUM' })).body.presets).toEqual([{ name: 'Easy Java', query: 'tiers=EASY,MEDIUM' }]);
    expect((await agent.get('/api/presets')).body).toMatchObject({ limit: 20, presets: [{ name: 'Easy Java' }] });
    for (let i = 0; i < 19; i++) await save({ name: `p${i}`, query: '' });
    const over = await save({ name: 'one too many', query: '' });
    expect(over.status).toBe(403);
    const del = await agent.delete(`/api/presets/${encodeURIComponent('Easy Java')}`).set('Origin', ORIGIN);
    expect(del.body.presets).toHaveLength(19);
    expect((await save({ name: '', query: '' })).status).toBe(400);
  });
});
