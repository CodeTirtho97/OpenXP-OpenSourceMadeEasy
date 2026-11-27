import { describe, it, expect } from 'vitest';
import { buildSearchKey, normalizeFilters } from '../../src/fetch/searchKey.js';
import { spreadPick } from '../../src/fetch/fetchJob.js';
import { JobRunner } from '../../src/fetch/jobRunner.js';
import { friendlyFetchError } from '../../src/fetch/searchService.js';
import { GitHubRateLimitError } from '../../src/github/client.js';
import { batchReposByQueryLength } from '../../src/github/queries.js';

describe('buildSearchKey', () => {
  it('is deterministic: case, order, duplicates and spaces do not matter', () => {
    const a = buildSearchKey({ languages: ['Python', 'java'], minStars: 100, topics: ['web', 'API'] });
    const b = buildSearchKey({ languages: [' JAVA', 'python', 'Python'], minStars: 100.7, topics: ['api', 'web'] });
    expect(a).toBe('lang=java,python|minStars=100|topics=api,web');
    expect(b).toBe(a);
  });
  it('normalizes bad numbers and empty values', () => {
    expect(normalizeFilters({ languages: ['', 'Go'], minStars: -5, topics: [' '] })).toEqual({ languages: ['go'], minStars: 0, topics: [] });
  });
});

describe('spreadPick', () => {
  it('keeps everything when there are few items', () => {
    expect(spreadPick([1, 2, 3], 5)).toEqual([1, 2, 3]);
  });
  it('spreads picks across the whole list', () => {
    expect(spreadPick(Array.from({ length: 100 }, (_, i) => i), 4)).toEqual([0, 25, 50, 75]);
  });
});

describe('batchReposByQueryLength with a repo cap', () => {
  it('never puts more than maxRepos in one query', () => {
    const repos = Array.from({ length: 60 }, (_, i) => `o/r${i}`);
    const batches = batchReposByQueryLength(repos, 10_000, 25);
    expect(batches.map((b) => b.length)).toEqual([25, 25, 10]);
  });
});

describe('JobRunner', () => {
  it('runs at most N jobs at once, in order', async () => {
    const runner = new JobRunner(2);
    let active = 0;
    let peak = 0;
    const order: number[] = [];
    const job = (n: number) => async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 15));
      order.push(n);
      active--;
    };
    await Promise.all([1, 2, 3, 4, 5].map((n) => runner.run(job(n))));
    expect(peak).toBe(2);
    expect(order[0]).toBeLessThan(3);
    expect(runner.active).toBe(0);
  });
  it('keeps going after a failed job', async () => {
    const runner = new JobRunner(1);
    await expect(runner.run(async () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(await runner.run(async () => 42)).toBe(42);
  });
});

describe('friendlyFetchError', () => {
  it('explains rate limits, revoked tokens and other failures', () => {
    expect(friendlyFetchError(new GitHubRateLimitError('GitHub rate limit reached. Try again in about 5 minute(s).', 300))).toMatch(/rate limit/);
    expect(friendlyFetchError({ status: 401 })).toMatch(/sign in again/);
    expect(friendlyFetchError(new Error('ECONNRESET'))).toMatch(/try again/i);
  });
});
