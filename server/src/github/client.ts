import { Octokit } from 'octokit';

export class GitHubRateLimitError extends Error {
  constructor(
    message: string,
    readonly retryAfterSeconds: number,
  ) {
    super(message);
    this.name = 'GitHubRateLimitError';
  }
}

/** Runs async tasks strictly one at a time (search endpoints are rate-limited to 30/min). */
export class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.tail.then(task, task);
    this.tail = result.catch(() => undefined);
    return result;
  }
}

/** Parses the page number of rel="last" from a Link header; undefined if there's no last page. */
export function parseLastPage(link: string | undefined | null): number | undefined {
  if (!link) return undefined;
  const match = /<([^>]+)>;\s*rel="last"/.exec(link);
  if (!match) return undefined;
  const page = new URL(match[1]).searchParams.get('page');
  return page ? Number(page) : undefined;
}

/** The part of the throttle handler options we read (the plugin's own types aren't exported). */
interface ThrottleOptions {
  request: { retryCount: number };
}

export interface ClientOptions {
  token: string;
  baseUrl?: string;
  /** Primary-limit waits shorter than this many seconds are retried once. */
  maxAutoRetrySeconds?: number;
  /** Set false to disable the retry plugin's 5xx retries (tests). */
  retryEnabled?: boolean;
  /** Set false to disable the throttling plugin (its 2s spacing between searches slows tests down). */
  throttleEnabled?: boolean;
}

export type GitHubClient = ReturnType<typeof createGitHubClient>;

/** An Octokit client for one token, with throttling, one-time retries and clear rate-limit errors. */
export function createGitHubClient(opts: ClientOptions) {
  const maxWait = opts.maxAutoRetrySeconds ?? 60;
  const octokit = new Octokit({
    auth: opts.token,
    ...(opts.baseUrl ? { baseUrl: opts.baseUrl } : {}),
    retry: { enabled: opts.retryEnabled ?? true },
    throttle: {
      enabled: opts.throttleEnabled ?? true,
      // Handlers return true to retry. Retry once, and only for short waits.
      onRateLimit: (retryAfter: number, options: ThrottleOptions) => options.request.retryCount === 0 && retryAfter < maxWait,
      onSecondaryRateLimit: (_retryAfter: number, options: ThrottleOptions) => options.request.retryCount === 0,
    },
  });
  const searchQueue = new SerialQueue();

  /** Turns a GitHub rate-limit failure into a clear, typed error. */
  async function guard<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (err) {
      const e = err as { status?: number; message?: string; response?: { headers?: Record<string, string> } };
      const h = e.response?.headers ?? {};
      if (e.status === 403 || e.status === 429) {
        if (h['x-ratelimit-remaining'] === '0' || /rate limit/i.test(e.message ?? '')) {
          const reset = Number(h['x-ratelimit-reset']);
          const retryAfter =
            Number(h['retry-after']) || (reset ? Math.max(0, reset - Math.floor(Date.now() / 1000)) : 60);
          throw new GitHubRateLimitError(
            `GitHub rate limit reached. Try again in about ${Math.ceil(retryAfter / 60)} minute(s).`,
            retryAfter,
          );
        }
      }
      throw err;
    }
  }

  return {
    octokit,

    searchRepos: (q: string) =>
      searchQueue
        .run(() => guard(() => octokit.rest.search.repos({ q, sort: 'stars', order: 'desc', per_page: 100 })))
        .then((r) => r.data),

    searchIssues: (q: string, page = 1, sort?: 'created' | 'updated') =>
      searchQueue
        .run(() => guard(() => octokit.rest.search.issuesAndPullRequests({ q, per_page: 100, page, ...(sort ? { sort, order: 'desc' as const } : {}) })))
        .then((r) => r.data),

    graphql: <T>(query: string, variables?: Record<string, unknown>) =>
      guard(() => octokit.graphql<T>(query, variables)),

    getCommunityProfile: (owner: string, repo: string) =>
      guard(() => octokit.rest.repos.getCommunityProfileMetrics({ owner, repo })).then((r) => r.data),

    /** Contributor count via per_page=1 and the last page number in the Link header. */
    async getContributorsCount(owner: string, repo: string): Promise<number> {
      const res = await guard(() => octokit.rest.repos.listContributors({ owner, repo, per_page: 1, anon: 'true' }));
      return parseLastPage(res.headers.link) ?? res.data.length;
    },

    getPull: (owner: string, repo: string, pull_number: number) =>
      guard(() => octokit.rest.pulls.get({ owner, repo, pull_number })).then((r) => r.data),

    listPullFiles: (owner: string, repo: string, pull_number: number) =>
      guard(() => octokit.paginate(octokit.rest.pulls.listFiles, { owner, repo, pull_number, per_page: 100 })),

    listPullReviews: (owner: string, repo: string, pull_number: number) =>
      guard(() => octokit.rest.pulls.listReviews({ owner, repo, pull_number, per_page: 100 })).then((r) => r.data),

    getCommit: (owner: string, repo: string, ref: string) => guard(() => octokit.rest.repos.getCommit({ owner, repo, ref })).then((r) => r.data),

    /** Compares base...head; status 'behind' or 'identical' means head is already part of base. */
    compareCommits: (owner: string, repo: string, base: string, head: string) =>
      guard(() => octokit.rest.repos.compareCommits({ owner, repo, base, head, per_page: 1 })).then((r) => r.data),

    getRepo: (owner: string, repo: string) => guard(() => octokit.rest.repos.get({ owner, repo })).then((r) => r.data),

    /** This token's remaining API budget (core, search, GraphQL). Asking doesn't count against the limit. */
    getRateLimit: () => guard(() => octokit.rest.rateLimit.get()).then((r) => r.data.resources),

    getIssue: (owner: string, repo: string, issue_number: number) =>
      guard(() => octokit.rest.issues.get({ owner, repo, issue_number })).then((r) => r.data),
  };
}
