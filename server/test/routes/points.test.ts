import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { ORIGIN, testApp } from '../helpers.js';

const { app } = testApp();

describe('GET /api/config/levels', () => {
  it('returns the levels and scoring config without needing a user', async () => {
    const res = await request(app).get('/api/config/levels');
    expect(res.status).toBe(200);
    expect(res.body.levels.levels).toHaveLength(7);
    expect(res.body.levels.levels[0]).toMatchObject({ level: 1, name: 'Rookie', minPoints: 0 });
    expect(res.body.levels.taskExamples['3'].EASY).toBeTruthy();
    expect(res.body.scoring.repoMultipliers).toHaveLength(3);
    expect(res.body.scoring.bonusFirstPrInNewOrg).toBe(25);
  });
});

describe('POST /api/points/preview', () => {
  const preview = (body: object) => request(app).post('/api/points/preview').set('Origin', ORIGIN).send(body);

  // The same scenarios as the plan's table, through the public endpoint.
  it.each([
    ['4', { userLevel: 3, issueLevel: 3, tier: 'MEDIUM', stars: 8000, firstInOrg: true }, 145],
    ['5', { userLevel: 3, issueLevel: 2, tier: 'HARD', stars: 300 }, 35],
    ['6', { userLevel: 3, issueLevel: 3, tier: 'EASY', stars: 1000, docsOnly: true }, 0],
    ['7', { userLevel: 1, issueLevel: 1, tier: 'MEDIUM', stars: 2000, docsOnly: true, firstInOrg: true }, 45],
    ['8', { userLevel: 3, issueLevel: 3, tier: 'EASY', stars: 1000, easyInRepoAtLevel: 3 }, 0],
    ['9', { userLevel: 3, issueLevel: 3, tier: 'EASY', stars: 1000, mergedInRepo: 1 }, 100],
    ['10', { userLevel: 3, issueLevel: 3, tier: 'EASY', stars: 1000, mergedInRepo: 2 }, 50],
    ['11', { userLevel: 2, issueLevel: 2, tier: 'EASY', stars: 50 }, 10],
    ['practice', { userLevel: 1, issueLevel: 1, tier: 'EASY', stars: 3, isPractice: true }, 10],
    ['practice again', { userLevel: 1, issueLevel: 1, tier: 'EASY', stars: 3, isPractice: true, practiceAlreadyScored: true }, 0],
  ])('scenario %s', async (_name, body, expected) => {
    const res = await preview(body);
    expect(res.status).toBe(200);
    expect(res.body.points).toBe(expected);
    expect(res.body.breakdown).toBeTruthy();
  });

  it('returns the breakdown the page needs to explain the number', async () => {
    const res = await preview({ userLevel: 3, issueLevel: 2, tier: 'HARD', stars: 8000, firstInOrg: true });
    expect(res.body.breakdown).toMatchObject({ base: 70, multiplier: 1.5, belowLevel: true, belowLevelFactor: 0.5 });
    expect(res.body.breakdown.bonuses[0].points).toBe(25);
  });

  it.each([
    [{ userLevel: 0, issueLevel: 3, tier: 'EASY', stars: 1 }],
    [{ userLevel: 3, issueLevel: 9, tier: 'EASY', stars: 1 }],
    [{ userLevel: 3, issueLevel: 3, tier: 'IMPOSSIBLE', stars: 1 }],
    [{ userLevel: 3, issueLevel: 3, tier: 'EASY', stars: -5 }],
    [{ userLevel: 3, issueLevel: 3, tier: 'EASY' }],
    [{}],
  ])('rejects invalid input %j', async (body) => {
    const res = await preview(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });
});

describe('GET /api/config/levels (classifier summary)', () => {
  it('includes the classifier weights, label values and health weights', async () => {
    const res = await request(app).get('/api/config/levels');
    expect(res.body.classifier.weights).toEqual({ labels: 0.4, text: 0.3, discussion: 0.15, repoSize: 0.15 });
    expect(res.body.classifier.labelValues.bug).toBe(45);
    expect(res.body.classifier.maintainerOverrides['size-s']).toBe('EASY');
    expect(res.body.classifier.health.hideBelow).toBe(30);
  });
});

describe('GET /api/config/plans', () => {
  it('returns Free and Pro limits without needing a user, and hides Admin', async () => {
    const res = await request(app).get('/api/config/plans');
    expect(res.status).toBe(200);
    expect(res.body.free.freshFetchesPerDay).toBe(10);
    expect(res.body.pro.maxActiveClaims).toBeNull();
    expect(res.body.pro.resumeFormats).toEqual(['md', 'tex']);
    expect(res.body.admin).toBeUndefined();
    expect(res.body.requestEmail).toBeNull(); // not configured in tests
  });

  it('includes the Pro request address only when it is configured (from PRO_REQUEST_EMAIL)', async () => {
    const { app: configured } = testApp({ proRequestEmail: 'pro@example.com' });
    expect((await request(configured).get('/api/config/plans')).body.requestEmail).toBe('pro@example.com');
  });
});

describe('POST /api/classify/preview', () => {
  const classify = (body: object) => request(app).post('/api/classify/preview').set('Origin', ORIGIN).send(body);

  it('runs the real classifier and returns every step', async () => {
    const body = { labels: ['bug', 'help wanted'], body: 'x'.repeat(1200) + ' see src/date.ts', commentsCount: 3, stars: 2500, contributorsCount: 60 };
    const res = await classify(body);
    expect(res.status).toBe(200);
    expect(res.body.labels).toEqual(['bug', 'help-wanted'])
    expect(res.body.parts.labels).toBe(45) // the highest label value
    expect(res.body.parts.discussion).toBe(24) // 3 comments × 8
    const { classifyIssue } = await import('../../src/classify/index.js');
    const real = classifyIssue({ rawLabels: body.labels, body: body.body, commentsCount: 3 }, { stars: 2500, contributorsCount: 60, isPractice: false });
    expect(res.body).toMatchObject({ complexity: real.complexity, level: real.level, tier: real.tier, basePoints: real.basePoints, source: 'AUTO' });
    expect(res.body.slot).toBe((real.level - 1) * 3 + ['EASY', 'MEDIUM', 'HARD'].indexOf(real.tier));
  });

  it('lets a maintainer label set the difficulty', async () => {
    const res = await classify({ labels: ['enhancement', 'size/S'], body: 'short', stars: 100 });
    expect(res.body).toMatchObject({ tier: 'EASY', source: 'MAINTAINER' });
  });

  it('keeps docs-only issues at Level 2 or below', async () => {
    const res = await classify({ labels: ['documentation'], body: 'y'.repeat(5000) + ' race condition architecture migration', commentsCount: 40, stars: 900000, contributorsCount: 5000 });
    expect(res.body.isDocsOnly).toBe(true);
    expect(res.body.level).toBeLessThanOrEqual(2);
  });

  it('rejects invalid input', async () => {
    expect((await classify({ commentsCount: -1 })).status).toBe(400);
  });
});
