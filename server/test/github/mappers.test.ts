import { describe, it, expect } from 'vitest';
import {
  aiPolicyFrom,
  competitionFrom,
  detectTech,
  isBot,
  mapIssueSearchItem,
  prStats,
  repoSnapshot,
  type GqlPr,
} from '../../src/github/mappers.js';

const user = (login: string) => ({ login, __typename: 'User' });
const bot = (login: string) => ({ login, __typename: 'Bot' });

describe('isBot', () => {
  it.each([
    [null, true],
    [bot('anything'), true],
    [user('renovate[bot]'), true],
    [user('dependabot'), true],
    [user('Dependabot'), true],
    [user('octocat'), false],
    [user('botanist'), false],
  ])('%j → %s', (author, expected) => {
    expect(isBot(author)).toBe(expected);
  });
});

function pr(opts: { author?: ReturnType<typeof user> | null; merged?: boolean; replyAfterH?: number; replier?: ReturnType<typeof user>; createdDay?: number }): GqlPr {
  const created = new Date(Date.UTC(2026, 9, opts.createdDay ?? 1));
  return {
    createdAt: created.toISOString(),
    mergedAt: opts.merged ? created.toISOString() : null,
    author: opts.author === undefined ? user('contrib') : opts.author,
    comments: { nodes: [] },
    reviews: {
      nodes:
        opts.replyAfterH === undefined ? [] : [{ createdAt: new Date(created.getTime() + opts.replyAfterH * 3_600_000).toISOString(), author: opts.replier ?? user('maintainer') }],
    },
  };
}

describe('prStats', () => {
  it('ignores bot-authored PRs and bot replies (Dependabot PRs, CLA bot comments)', () => {
    const prs = [
      ...Array.from({ length: 10 }, () => pr({ author: bot('dependabot'), merged: true })),
      ...[1, 2, 3, 4, 5].map((h, i) => pr({ merged: i < 2, replyAfterH: h })),
      pr({ merged: false, replyAfterH: 1, replier: bot('cla-assistant') }), // bot reply only → no sample
    ];
    expect(prStats(prs)).toEqual({ mergeRate: 2 / 6, medianReplyHours: 3 });
  });

  it('does not count the author replying to their own PR', () => {
    const prs = Array.from({ length: 6 }, () => pr({ replyAfterH: 1, replier: user('contrib') }));
    expect(prStats(prs).medianReplyHours).toBeNull();
  });

  it('returns null with fewer than 5 human samples', () => {
    expect(prStats([pr({ merged: true, replyAfterH: 2 })])).toEqual({ mergeRate: null, medianReplyHours: null });
  });

  it('uses the even-count median', () => {
    const prs = [1, 2, 3, 4, 5, 6].map((h) => pr({ replyAfterH: h }));
    expect(prStats(prs).medianReplyHours).toBe(3.5);
  });
});

describe('aiPolicyFrom (CONTRIBUTING text)', () => {
  it.each([
    ['Please disclose any AI-generated code in your PR.', 'MENTIONED'],
    ['We do not accept contributions written by an LLM.', 'MENTIONED'],
    ['Using GitHub Copilot is fine, but review its output.', 'MENTIONED'],
    ['Our AI policy: see below.', 'MENTIONED'],
    ['Run `npm run docs` to regenerate the auto-generated API docs.', 'NONE'],
    ['Fork the repo, create a branch and open a PR. Be kind!', 'NONE'],
    ['The maintainers will review your code.', 'NONE'], // "maintainers" contains "ai"
  ])('%j → %s', (text, expected) => {
    expect(aiPolicyFrom(text)).toBe(expected);
  });
  it('UNKNOWN without a CONTRIBUTING file', () => {
    expect(aiPolicyFrom(null)).toBe('UNKNOWN');
    expect(aiPolicyFrom('')).toBe('UNKNOWN');
  });
});

describe('detectTech', () => {
  it('reads dependency files, topics and CI', () => {
    expect(
      detectTech({ files: { 'package.json': '{"dependencies":{"react":"19","express":"5","mongoose":"9"}}' }, topics: ['kubernetes'], hasWorkflows: true }),
    ).toEqual(['express', 'github-actions', 'kubernetes', 'mongodb', 'node', 'react']);
    expect(detectTech({ files: { 'pom.xml': '<artifactId>spring-boot-starter</artifactId>' }, topics: [], hasWorkflows: false })).toEqual(['spring']);
    expect(detectTech({ files: { 'requirements.txt': 'Django==5\npsycopg[binary]' }, topics: [], hasWorkflows: false })).toEqual(['postgresql']); // case-sensitive substring
    expect(detectTech({ files: {}, topics: [], hasWorkflows: false })).toEqual([]);
  });
});

describe('competitionFrom', () => {
  it('counts claim comments and open PRs that mention the issue', () => {
    const node = {
      id: 'I_1',
      comments: {
        nodes: [
          { body: 'Can I work on this?' },
          { body: "I'd like to work on this one" },
          { body: 'please assign it to me' },
          { body: "I'm working on it" },
          { body: '/assign' },
          { body: 'This also happens on Windows.' },
        ],
      },
      timelineItems: { nodes: [{ source: { state: 'OPEN' } }, { source: { state: 'CLOSED' } }, { source: { state: 'MERGED' } }, { source: null }] },
    };
    expect(competitionFrom(node)).toEqual({ claimComments: 5, linkedPrAttempts: 1 });
  });
});

describe('mapIssueSearchItem', () => {
  const item = {
    node_id: 'I_1',
    number: 7,
    title: 'Fix it',
    body: null,
    html_url: 'https://github.com/a/b/issues/7',
    state: 'open',
    labels: ['bug', { name: 'good first issue' }, { name: undefined }],
    comments: 2,
    assignee: null,
    assignees: [],
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-02T00:00:00Z',
    repository_url: 'https://api.github.com/repos/a/b',
  };
  it('maps labels, assignment and dates', () => {
    expect(mapIssueSearchItem(item)).toMatchObject({ nodeId: 'I_1', body: '', rawLabels: ['bug', 'good first issue'], isAssigned: false, state: 'open' });
    expect(mapIssueSearchItem({ ...item, assignees: [{ login: 'x' }] }).isAssigned).toBe(true);
    expect(mapIssueSearchItem({ ...item, body: 'x'.repeat(50_000) }).body).toHaveLength(20_000);
  });
});

describe('repoSnapshot', () => {
  it('copies the filter fields with safe defaults', () => {
    expect(repoSnapshot({ fullName: 'a/b', owner: 'a', languages: [{ name: 'Go' }, { name: 'Shell' }, { name: 'C' }, { name: 'Make' }] })).toMatchObject({
      fullName: 'a/b',
      stars: 0,
      health: undefined, // unknown until stats are fetched
      topLanguages: ['Go', 'Shell', 'C'],
      aiPolicy: 'UNKNOWN',
      isPractice: false,
    });
  });
});
