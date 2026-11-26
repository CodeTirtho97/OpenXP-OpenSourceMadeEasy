import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { createGitHubClient, GitHubRateLimitError, parseLastPage, SerialQueue } from '../src/github/client.js';

const BASE = 'https://api.test.github';
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const client = () => createGitHubClient({ token: 'test-token', baseUrl: BASE, retryEnabled: false });

describe('parseLastPage', () => {
  it('reads the last page from a Link header', () => {
    const link = `<${BASE}/repos/o/r/contributors?per_page=1&page=2>; rel="next", <${BASE}/repos/o/r/contributors?per_page=1&page=137>; rel="last"`;
    expect(parseLastPage(link)).toBe(137);
  });
  it('returns undefined without a last link', () => {
    expect(parseLastPage(undefined)).toBeUndefined();
    expect(parseLastPage('')).toBeUndefined();
  });
});

describe('SerialQueue', () => {
  it('runs tasks one at a time, in order, even if one fails', async () => {
    const q = new SerialQueue();
    let running = 0;
    let maxRunning = 0;
    const order: number[] = [];
    const task = (n: number, fail = false) => () =>
      (async () => {
        running++;
        maxRunning = Math.max(maxRunning, running);
        await new Promise((r) => setTimeout(r, 10));
        running--;
        order.push(n);
        if (fail) throw new Error('boom');
        return n;
      })();
    const results = await Promise.allSettled([q.run(task(1)), q.run(task(2, true)), q.run(task(3))]);
    expect(maxRunning).toBe(1);
    expect(order).toEqual([1, 2, 3]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
  });
});

describe('GitHub client', () => {
  it('sends the token and the search query', async () => {
    let auth = '';
    let q = '';
    server.use(
      http.get(`${BASE}/search/issues`, ({ request }) => {
        auth = request.headers.get('authorization') ?? '';
        q = new URL(request.url).searchParams.get('q') ?? '';
        return HttpResponse.json({ total_count: 0, incomplete_results: false, items: [] });
      }),
    );
    const res = await client().searchIssues('repo:a/b is:issue', 2);
    expect(res.total_count).toBe(0);
    expect(auth).toBe('token test-token');
    expect(q).toBe('repo:a/b is:issue');
  });

  it('computes contributor count from the Link header', async () => {
    server.use(
      http.get(`${BASE}/repos/o/r/contributors`, () =>
        HttpResponse.json([{ login: 'a' }], {
          headers: { link: `<${BASE}/repos/o/r/contributors?per_page=1&anon=true&page=42>; rel="last"` },
        }),
      ),
    );
    expect(await client().getContributorsCount('o', 'r')).toBe(42);
  });

  it('paginates PR files', async () => {
    server.use(
      http.get(`${BASE}/repos/o/r/pulls/5/files`, ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page') ?? 1);
        const headers = page === 1 ? { link: `<${BASE}/repos/o/r/pulls/5/files?page=2>; rel="next"` } : undefined;
        return HttpResponse.json([{ filename: `f${page}.md` }], { headers });
      }),
    );
    const files = await client().listPullFiles('o', 'r', 5);
    expect(files.map((f) => f.filename)).toEqual(['f1.md', 'f2.md']);
  });

  it('turns a long primary rate limit into a clear error without retrying', async () => {
    let hits = 0;
    const reset = Math.floor(Date.now() / 1000) + 600;
    server.use(
      http.get(`${BASE}/search/repositories`, () => {
        hits++;
        return HttpResponse.json(
          { message: 'API rate limit exceeded for user.' },
          { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } },
        );
      }),
    );
    const err = await client()
      .searchRepos('language:Java')
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GitHubRateLimitError);
    expect((err as GitHubRateLimitError).message).toMatch(/rate limit/i);
    expect(hits).toBe(1);
  });

  it('retries once after a short primary rate limit, then succeeds', async () => {
    let hits = 0;
    const reset = Math.floor(Date.now() / 1000) + 2;
    server.use(
      http.get(`${BASE}/search/repositories`, () => {
        hits++;
        if (hits === 1) {
          return HttpResponse.json(
            { message: 'API rate limit exceeded for user.' },
            { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } },
          );
        }
        return HttpResponse.json({ total_count: 1, incomplete_results: false, items: [] });
      }),
    );
    const res = await client().searchRepos('language:Java');
    expect(res.total_count).toBe(1);
    expect(hits).toBe(2);
  }, 15000);
});
