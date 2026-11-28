import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type request from 'supertest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { Claim } from '../../src/models/Claim.js';
import { Issue } from '../../src/models/Issue.js';
import { User } from '../../src/models/User.js';
import { evidenceFrom, stateFromEvidence, type GqlClaimIssue } from '../../src/tracker/claimCheck.js';
import { ORIGIN, onUnhandled, signIn, startDb, testApp } from '../helpers.js';
import { issueDoc } from '../fixtures/seed.js';

const NOW = new Date('2026-11-20T12:00:00Z');
const comment = (login: string, at: string, association = 'NONE') => ({ author: { login }, authorAssociation: association, createdAt: at, url: `https://github.com/acme/app/issues/1#c-${login}-${at}` });
const pr = (over: Record<string, unknown> = {}) => ({
  number: 51,
  url: 'https://github.com/acme/app/pull/51',
  state: 'OPEN',
  createdAt: '2026-11-18T00:00:00Z',
  reviewDecision: null,
  additions: 120,
  deletions: 30,
  changedFiles: 4,
  author: { login: 'alice' },
  repository: { nameWithOwner: 'acme/app' },
  commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
  ...over,
});
const issue = (over: Partial<GqlClaimIssue> = {}): GqlClaimIssue => ({
  id: 'SEED_1',
  state: 'OPEN',
  assignees: { nodes: [] },
  comments: { nodes: [] },
  timelineItems: { nodes: [] },
  ...over,
});

// ---------------------------------------------------------------- pure
describe('evidenceFrom', () => {
  it('finds nothing on an untouched issue', () => {
    const ev = evidenceFrom(issue(), 'alice', NOW);
    expect(ev).toMatchObject({ asked: null, goAhead: null, pr: null, issueOpen: true });
    expect(stateFromEvidence(ev)).toBeNull();
  });

  it('Asked = your first comment, with its link', () => {
    const ev = evidenceFrom(issue({ comments: { nodes: [comment('bob', '2026-11-01T00:00:00Z'), comment('Alice', '2026-11-02T00:00:00Z'), comment('alice', '2026-11-03T00:00:00Z')] } }), 'alice', NOW);
    expect(ev.asked).toEqual({ at: '2026-11-02T00:00:00Z', url: expect.stringContaining('Alice') });
    expect(stateFromEvidence(ev)).toBe('COMMENTED');
  });

  it("a maintainer's reply after your comment is the go-ahead; a stranger's or an earlier one isn't", () => {
    const nodes = [
      comment('owner', '2026-11-01T00:00:00Z', 'OWNER'), // before you asked
      comment('alice', '2026-11-02T00:00:00Z'),
      comment('rando', '2026-11-03T00:00:00Z', 'CONTRIBUTOR'),
      comment('mia', '2026-11-04T00:00:00Z', 'MEMBER'),
    ];
    const ev = evidenceFrom(issue({ comments: { nodes } }), 'alice', NOW);
    expect(ev.goAhead).toEqual({ kind: 'reply', at: '2026-11-04T00:00:00Z', url: expect.any(String), by: 'mia' });
    expect(stateFromEvidence(ev)).toBe('ASSIGNED');
  });

  it('being assigned is the go-ahead, even without a comment', () => {
    const ev = evidenceFrom(
      issue({ assignees: { nodes: [{ login: 'alice' }] }, timelineItems: { nodes: [{ __typename: 'AssignedEvent', createdAt: '2026-11-05T00:00:00Z', assignee: { login: 'alice' } }] } }),
      'alice',
      NOW,
    );
    expect(ev.goAhead).toEqual({ kind: 'assigned', at: '2026-11-05T00:00:00Z' });
  });

  it("finds your PR that mentions the issue, with review, checks and size; ignores other people's", () => {
    const ev = evidenceFrom(
      issue({
        timelineItems: {
          nodes: [
            { __typename: 'CrossReferencedEvent', source: pr({ number: 9, author: { login: 'bob' } }) },
            { __typename: 'CrossReferencedEvent', source: pr({ reviewDecision: 'CHANGES_REQUESTED', commits: { nodes: [{ commit: { statusCheckRollup: { state: 'FAILURE' } } }] } }) },
            { __typename: 'CrossReferencedEvent', source: {} }, // an issue, not a PR
          ],
        },
      }),
      'alice',
      NOW,
    );
    expect(ev.pr).toEqual({ repo: 'acme/app', number: 51, url: 'https://github.com/acme/app/pull/51', state: 'OPEN', review: 'CHANGES_REQUESTED', checks: 'failing', additions: 120, deletions: 30, files: 4 });
    expect(stateFromEvidence(ev)).toBe('CHANGES_REQUESTED');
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

let a: request.Agent;
beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Issue.deleteMany({}), Claim.deleteMany({})]);
  const { app } = testApp();
  a = await signIn(app, server, { id: 101, login: 'alice' });
  await User.updateMany({}, { $set: { level: 3 } });
});

/** GitHub's GraphQL endpoint answering the claim check with the given issue nodes; counts the calls. */
function mockCheck(nodes: (GqlClaimIssue | null)[]) {
  const calls: unknown[] = [];
  server.use(
    http.post('https://api.github.com/graphql', async ({ request: req }) => {
      calls.push(await req.json());
      return HttpResponse.json({ data: { nodes, rateLimit: { cost: 1, remaining: 4999, resetAt: NOW.toISOString() } } });
    }),
  );
  return calls;
}
const claimIssue = async (state?: string) => {
  const id = String((await Issue.create(issueDoc({ level: 3 })))._id);
  return (await a.post('/api/claims').set('Origin', ORIGIN).send({ issueId: id, ...(state ? { state } : {}) })).body.id as string;
};
const check = (force = false) => a.post('/api/claims/check').set('Origin', ORIGIN).send({ force });

describe('POST /api/claims/check', () => {
  it('stores the evidence and moves the claim forward, marking the move as the check', async () => {
    const id = await claimIssue();
    mockCheck([issue({ comments: { nodes: [comment('alice', '2026-11-02T00:00:00Z'), comment('mia', '2026-11-03T00:00:00Z', 'MAINTAINER')] }, assignees: { nodes: [{ login: 'alice' }] } })]);
    expect((await check()).body).toEqual({ checked: 1, moved: 1 });
    const list = (await a.get('/api/claims')).body;
    expect(list.claims[0]).toMatchObject({ id, state: 'ASSIGNED', evidence: { asked: { at: '2026-11-02T00:00:00Z' }, goAhead: { kind: 'assigned' } } });
    expect(list.claims[0].history.at(-1)).toMatchObject({ state: 'ASSIGNED', by: 'check' });
  });

  it("never moves a claim back, and skips claims checked recently unless forced", async () => {
    const id = await claimIssue();
    await a.patch(`/api/claims/${id}`).set('Origin', ORIGIN).send({ state: 'ASSIGNED' });
    const calls = mockCheck([issue()]); // nothing on GitHub yet
    await check();
    expect((await a.get('/api/claims')).body.claims[0].state).toBe('ASSIGNED');
    await check();
    expect(calls).toHaveLength(1); // second call was within 15 minutes
    await check(true);
    expect(calls).toHaveLength(2);
  });

  it('a saved issue moves to Asked when your comment shows up', async () => {
    await claimIssue('WATCHING');
    mockCheck([issue({ comments: { nodes: [comment('alice', '2026-11-02T00:00:00Z')] } })]);
    await check();
    expect((await a.get('/api/claims')).body.claims[0].state).toBe('COMMENTED');
  });

  it('confirming the current step by hand is recorded as yours', async () => {
    const id = await claimIssue();
    await a.patch(`/api/claims/${id}`).set('Origin', ORIGIN).send({ state: 'COMMENTED' });
    const history = (await a.get('/api/claims')).body.claims[0].history;
    expect(history.map((h: { by: string }) => h.by)).toEqual(['claim', 'you']);
  });
});
