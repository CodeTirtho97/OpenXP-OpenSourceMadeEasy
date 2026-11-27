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
