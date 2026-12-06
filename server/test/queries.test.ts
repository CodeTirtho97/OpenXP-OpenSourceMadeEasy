import { describe, it, expect } from 'vitest';
import {
  authoredPrsQuery,
  batchReposByQueryLength,
  issueSearchQuery,
  repoSearchQuery,
} from '../src/github/queries.js';

describe('repoSearchQuery', () => {
  it('builds the repo search with all qualifiers', () => {
    expect(
      repoSearchQuery({ language: 'Java', minStars: 100, pushedAfter: '2026-08-01', qualifier: 'good-first-issues' }),
    ).toBe('language:Java stars:>=100 pushed:>2026-08-01 archived:false good-first-issues:>2');
  });
  it('supports a star range', () => {
    const q = repoSearchQuery({ language: 'Go', minStars: 50, maxStars: 300, pushedAfter: '2026-08-01', qualifier: 'good-first-issues' });
    expect(q).toContain('stars:50..300');
    expect(q).not.toContain('>=');
  });
  it('adds a topic and quotes multi-word languages', () => {
    const q = repoSearchQuery({
      language: 'Jupyter Notebook',
      minStars: 50,
      pushedAfter: '2026-08-01',
      qualifier: 'help-wanted-issues',
      topic: 'react',
    });
    expect(q).toContain('language:"Jupyter Notebook"');
    expect(q).toContain('help-wanted-issues:>2');
    expect(q.endsWith('topic:react')).toBe(true);
  });
});

describe('issueSearchQuery', () => {
  it('lists repos then the fixed filters', () => {
    expect(issueSearchQuery(['a/b', 'c/d'])).toBe('repo:a/b repo:c/d is:issue is:open no:assignee -linked:pr');
  });
});

describe('issueSearchQuery labels', () => {
  it('ORs labels in one qualifier and quotes multi-word ones', () => {
    expect(issueSearchQuery(['a/b'], ['good first issue', 'bug'])).toBe('repo:a/b is:issue is:open no:assignee -linked:pr label:"good first issue",bug');
  });
});

describe('batchReposByQueryLength', () => {
  const repos = Array.from({ length: 20 }, (_, i) => `some-organisation/repository-number-${i}`);

  it('never produces a query over the limit', () => {
    const batches = batchReposByQueryLength(repos, 240);
    expect(batches.length).toBeGreaterThan(1);
    for (const b of batches) expect(issueSearchQuery(b).length).toBeLessThanOrEqual(240);
  });
  it('keeps every repo exactly once, in order', () => {
    expect(batchReposByQueryLength(repos, 240).flat()).toEqual(repos);
  });
  it('gives an over-long single repo its own batch', () => {
    const huge = `o/${'x'.repeat(400)}`;
    expect(batchReposByQueryLength(['a/b', huge, 'c/d'], 240)).toEqual([['a/b'], [huge], ['c/d']]);
  });
  it('handles an empty list', () => {
    expect(batchReposByQueryLength([], 240)).toEqual([]);
  });
});

describe('authoredPrsQuery', () => {
  it('uses updated: for incremental sync', () => {
    expect(authoredPrsQuery('me', '2026-11-01')).toBe('is:pr author:me -user:me updated:>2026-11-01');
    expect(authoredPrsQuery('me')).toBe('is:pr author:me -user:me');
  });
});
