import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type request from 'supertest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { Issue } from '../../src/models/Issue.js';
import { PullRequest } from '../../src/models/PullRequest.js';
import { Repo } from '../../src/models/Repo.js';
import { User } from '../../src/models/User.js';
import { weekStart } from '../../src/suggest/suggestions.js';
import { onUnhandled, signIn, startDb, testApp } from '../helpers.js';
import { issueDoc } from '../fixtures/seed.js';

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

let agent: request.Agent;
let userId: unknown;
beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Issue.deleteMany({}), PullRequest.deleteMany({}), Repo.deleteMany({})]);
  const { app } = testApp();
  agent = await signIn(app, server, { id: 101, login: 'alice' });
  userId = (await User.findOne({ githubId: 101 }))!._id;
  githubCalls = 0;
  server.use(
    http.all('https://api.github.com/*', () => {
      githubCalls++;
      return HttpResponse.json({}, { status: 500 });
    }),
  );
});

const setUser = (fields: Record<string, unknown>) => User.updateOne({ githubId: 101 }, { $set: fields });
const get = async () => {
  const res = await agent.get('/api/suggestions');
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body;
};
let prNumber = 0;
const mergedPr = (repoFullName: string, over: Record<string, unknown> = {}) =>
  PullRequest.create({ userId, repoFullName, number: ++prNumber, url: `https://github.com/${repoFullName}/pull/${prNumber}`, title: 'A fix', state: 'MERGED', mergedAt: new Date(), ...over });

describe('Top 3', () => {
  it('picks the 3 best-fitting claimable issues at your level, one per repo, preferring your languages', async () => {
    await setUser({ level: 3, preferredLangs: ['Go'] });
    await Issue.insertMany([
      issueDoc({ title: 'go-best', level: 3, repo: { fullName: 'g/one', primaryLanguage: 'Go', health: 95 } }),
      issueDoc({ title: 'go-same-repo', level: 3, comments: 4, repo: { fullName: 'g/one', primaryLanguage: 'Go', health: 95 } }), // same repo, a bit more contested
      issueDoc({ title: 'go-second', level: 3, repo: { fullName: 'g/two', primaryLanguage: 'Go', health: 70 } }),
      issueDoc({ title: 'java-fill', level: 3, repo: { fullName: 'j/one', primaryLanguage: 'Java', health: 99 } }),
      issueDoc({ title: 'java-fill-2', level: 3, repo: { fullName: 'j/two', primaryLanguage: 'Java', health: 60 } }),
      issueDoc({ title: 'go-assigned', level: 3, assigned: true, repo: { fullName: 'g/three', primaryLanguage: 'Go' } }),
      issueDoc({ title: 'go-has-pr', level: 3, prs: 1, repo: { fullName: 'g/four', primaryLanguage: 'Go' } }),
      issueDoc({ title: 'go-closed', level: 3, state: 'closed', repo: { fullName: 'g/five', primaryLanguage: 'Go' } }),
      issueDoc({ title: 'go-low-health', level: 3, repo: { fullName: 'g/six', primaryLanguage: 'Go', health: 10 } }),
      issueDoc({ title: 'go-locked-next-level', level: 4, tier: 'EASY', repo: { fullName: 'g/seven', primaryLanguage: 'Go' } }),
      issueDoc({ title: 'go-too-easy', level: 2, repo: { fullName: 'g/eight', primaryLanguage: 'Go' } }),
    ]);
    const { top3 } = await get();
    expect(top3.map((i: { title: string }) => i.title)).toEqual(['go-best', 'go-second', 'java-fill']);
    expect(top3[0]).toMatchObject({ locked: false, whyChips: expect.arrayContaining(['Go match']) });
    expect(githubCalls).toBe(0);
  });

  it('Level-1 users can be offered Level 2 EASY issues', async () => {
    await Issue.insertMany([issueDoc({ title: 'l2-easy', level: 2, tier: 'EASY' }), issueDoc({ title: 'l2-medium', level: 2, tier: 'MEDIUM' })]);
    expect((await get()).top3.map((i: { title: string }) => i.title)).toEqual(['l2-easy']);
  });

  it('is empty when nothing has been fetched yet', async () => {
    expect((await get()).top3).toEqual([]);
  });
});

describe('Next up', () => {
  it('is null before your first merge', async () => {
    expect((await get()).nextUp).toBeNull();
  });

  it('suggests the best issue in the repo of your latest merge, at the same or next tier', async () => {
    await setUser({ level: 3 });
    await mergedPr('other/repo', { mergedAt: new Date(Date.now() - 86_400_000), scoring: { tier: 'HARD', level: 3, userLevel: 3, isPractice: false } });
    await mergedPr('Acme/App', { scoring: { tier: 'EASY', level: 3, userLevel: 3, isPractice: false } }); // latest
    await Issue.insertMany([
      issueDoc({ title: 'same-repo-hard', level: 3, tier: 'HARD', repo: { fullName: 'acme/app' } }), // tier too high
      issueDoc({ title: 'same-repo-medium', level: 3, tier: 'MEDIUM', repo: { fullName: 'acme/app' } }),
      issueDoc({ title: 'other-repo', level: 3, tier: 'EASY', repo: { fullName: 'zzz/elsewhere', health: 100 } }),
    ]);
    const { nextUp } = await get();
    expect(nextUp.basedOn).toMatchObject({ repoFullName: 'Acme/App' });
    expect(nextUp.issue.title).toBe('same-repo-medium');
  });

  it('says so when that repo has nothing suitable', async () => {
    await mergedPr('acme/app');
    expect((await get()).nextUp).toMatchObject({ basedOn: { repoFullName: 'acme/app' }, issue: null });
  });
});

describe('Starter path', () => {
  it('shows a checklist, the starter repos and easy issues in them while under 100 XP', async () => {
    await Repo.create({ nodeId: 'R1', fullName: 'mdn/content', owner: 'mdn', stars: 9000, description: 'MDN docs' });
    await Issue.insertMany([issueDoc({ title: 'mdn-typo', level: 1, tier: 'EASY', labels: ['docs'], repo: { fullName: 'mdn/content' } })]);
    const { starterPath } = await get();
    expect(starterPath.pointsToGo).toBe(100);
    expect(starterPath.steps.map((s: { done: boolean }) => s.done)).toEqual([false, false, false]);
    expect(starterPath.repos.map((r: { fullName: string }) => r.fullName)).toEqual(['firstcontributions/first-contributions', 'mdn/content', 'freeCodeCamp/freeCodeCamp']);
    expect(starterPath.repos[0]).toMatchObject({ practice: true, note: expect.stringContaining('10 XP') });
    expect(starterPath.repos[1]).toMatchObject({ stars: 9000, description: 'MDN docs' });
    expect(starterPath.starterIssues.map((i: { title: string }) => i.title)).toEqual(['mdn-typo']);
  });

  it('ticks off steps as you progress', async () => {
    await setUser({ totalPoints: 60 });
    await mergedPr('firstcontributions/first-contributions');
    await mergedPr('acme/app');
    const { starterPath } = await get();
    expect(starterPath.pointsToGo).toBe(40);
    expect(starterPath.steps.map((s: { id: string; done: boolean }) => [s.id, s.done])).toEqual([
      ['practice', true],
      ['first-real', true],
      ['level-2', false],
    ]);
  });

  it('disappears at 100 XP', async () => {
    await setUser({ totalPoints: 100, level: 2 });
    expect((await get()).starterPath).toBeNull();
  });
});

describe('Weekly goal', () => {
  it('counts PRs merged since Monday (UTC) against the goal', async () => {
    await setUser({ weeklyGoal: 2 });
    const monday = weekStart(new Date());
    await mergedPr('a/b', { mergedAt: new Date(monday.getTime() + 3_600_000) });
    await mergedPr('a/c', { mergedAt: new Date(monday.getTime() - 3_600_000) }); // last week
    await PullRequest.create({ userId, repoFullName: 'a/d', number: 999, url: 'u', title: 't', state: 'OPEN' }); // not merged
    expect((await get()).weekly).toMatchObject({ goal: 2, mergedThisWeek: 1 });
  });

  it('weekStart is Monday 00:00 UTC', () => {
    expect(weekStart(new Date('2026-11-27T15:00:00Z')).toISOString()).toBe('2026-11-23T00:00:00.000Z'); // a Friday
    expect(weekStart(new Date('2026-11-23T00:00:00Z')).toISOString()).toBe('2026-11-23T00:00:00.000Z'); // Monday
    expect(weekStart(new Date('2026-11-29T23:59:00Z')).toISOString()).toBe('2026-11-23T00:00:00.000Z'); // Sunday
  });
});

it('requires sign-in', async () => {
  const { default: supertest } = await import('supertest');
  expect((await supertest(testApp().app).get('/api/suggestions')).status).toBe(401);
});
