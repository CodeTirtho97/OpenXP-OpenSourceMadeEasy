import { http, HttpResponse } from 'msw';

/** A small in-memory GitHub for fetch-pipeline tests (MSW handlers + call counters). */
export interface FakeRepo {
  owner: string;
  name: string;
  stars: number;
  language: string;
}

export interface FakeIssue {
  repo: string; // owner/name
  number: number;
  title: string;
  labels: string[];
  body?: string;
  comments?: number;
  assigned?: boolean;
  state?: 'open' | 'closed';
  claimComments?: number;
  openLinkedPrs?: number;
}

const API = 'https://api.github.com';
const nodeIdOf = (i: FakeIssue) => `I_${i.repo}#${i.number}`;
const repoNodeId = (r: FakeRepo) => `R_${r.owner}/${r.name}`;
const fullName = (r: FakeRepo) => `${r.owner}/${r.name}`;
const DAY = 24 * 3600 * 1000;

export function makeRepos(language: string, count: number, starsFrom = 200): FakeRepo[] {
  return Array.from({ length: count }, (_, i) => ({ owner: `${language.toLowerCase()}-org`, name: `lib${i}`, stars: starsFrom + i * 500, language }));
}

export function makeIssues(repos: FakeRepo[], perRepo = 3): FakeIssue[] {
  const labelSets = [['good first issue'], ['bug'], ['documentation'], ['enhancement', 'help wanted']];
  return repos.flatMap((r, ri) =>
    Array.from({ length: perRepo }, (_, k) => ({
      repo: fullName(r),
      number: k + 1,
      title: `Issue ${k + 1} in ${r.name}`,
      labels: labelSets[(ri + k) % labelSets.length],
      body: k === 0 ? 'Short description.' : 'A longer description '.repeat(30),
      comments: k,
      claimComments: k === 1 ? 1 : 0,
    })),
  );
}

function humanPr(i: number, merged: boolean, replyHours: number) {
  const created = new Date(Date.UTC(2026, 9, 1 + i));
  const by = (login: string, type = 'User') => ({ login, __typename: type });
  return {
    createdAt: created.toISOString(),
    mergedAt: merged ? new Date(created.getTime() + DAY).toISOString() : null,
    author: by(`contrib${i}`),
    comments: { nodes: [{ createdAt: new Date(created.getTime() + 600_000).toISOString(), author: by('cla-assistant[bot]', 'Bot') }] },
    reviews: { nodes: [{ createdAt: new Date(created.getTime() + replyHours * 3_600_000).toISOString(), author: by('maintainer') }] },
  };
}

function repoDetails(r: FakeRepo) {
  const botPrs = Array.from({ length: 10 }, (_, i) => ({
    createdAt: new Date(Date.UTC(2026, 9, 1 + i)).toISOString(),
    mergedAt: new Date(Date.UTC(2026, 9, 1 + i, 1)).toISOString(),
    author: { login: 'dependabot', __typename: 'Bot' },
    comments: { nodes: [] },
    reviews: { nodes: [] },
  }));
  // 6 human PRs: 3 merged, replies after 2,4,6,8,10,12 hours → mergeRate 0.5, median reply 7h (bots ignored)
  const humans = [2, 4, 6, 8, 10, 12].map((h, i) => humanPr(i, i % 2 === 0, h));
  return {
    stargazerCount: r.stars,
    forkCount: Math.round(r.stars / 10),
    pushedAt: new Date(Date.now() - 2 * DAY).toISOString(),
    isArchived: false,
    description: `The ${r.name} project`,
    licenseInfo: { spdxId: 'MIT' },
    primaryLanguage: { name: r.language },
    languages: { edges: [{ size: 1000, node: { name: r.language } }] },
    repositoryTopics: { nodes: [] },
    codeOfConduct: { name: 'Contributor Covenant' },
    contributingGuidelines: { body: 'Please open an issue first.', url: `https://github.com/${fullName(r)}/blob/main/CONTRIBUTING.md` },
    workflows: { __typename: 'Tree' },
    docsDir: r.language === 'JavaScript' ? { __typename: 'Tree' } : null,
    pkg: r.language === 'JavaScript' ? { text: '{"dependencies":{"express":"^5","mongoose":"^9"}}' } : null,
    pom: null,
    req: null,
    pullRequests: { nodes: [...botPrs, ...humans] },
  };
}

export interface FakeGitHubOptions {
  repos: FakeRepo[];
  issues: FakeIssue[];
  /** If set, repo search requests wait for this promise (to hold a job "running"). */
  gate?: Promise<void>;
  /** If set, repo-details GraphQL requests wait for this promise (job holds after early results). */
  detailsGate?: Promise<void>;
  /** Make issue search fail with a long primary rate limit. */
  rateLimitIssues?: boolean;
  /** Repos that repo search never returns, but that getRepo and a language-wide issue search can reach. */
  hiddenRepos?: FakeRepo[];
}

export function fakeGitHub(opts: FakeGitHubOptions) {
  const state = { ...opts };
  const hits = { searchRepos: 0, searchIssues: 0, graphql: 0, rest: 0 };
  const authHeaders: string[] = [];
  const record = (req: Request) => authHeaders.push(req.headers.get('authorization') ?? '');

  const issueItem = (i: FakeIssue) => ({
    node_id: nodeIdOf(i),
    number: i.number,
    title: i.title,
    body: i.body ?? '',
    html_url: `https://github.com/${i.repo}/issues/${i.number}`,
    state: i.state ?? 'open',
    labels: i.labels.map((name) => ({ name })),
    comments: i.comments ?? 0,
    assignee: i.assigned ? { login: 'someone' } : null,
    assignees: i.assigned ? [{ login: 'someone' }] : [],
    created_at: new Date(Date.UTC(2026, 10, i.number)).toISOString(),
    updated_at: new Date(Date.UTC(2026, 10, i.number)).toISOString(),
    repository_url: `${API}/repos/${i.repo}`,
  });
  const repoItem = (r: FakeRepo) => ({
    node_id: repoNodeId(r),
    full_name: fullName(r),
    owner: { login: r.owner },
    description: null,
    stargazers_count: r.stars,
    forks_count: 1,
    license: { spdx_id: 'MIT' },
    language: r.language,
    topics: [],
    pushed_at: new Date().toISOString(),
    archived: false,
  });

  const handlers = [
    http.get(`${API}/search/repositories`, async ({ request }) => {
      record(request);
      hits.searchRepos++;
      if (state.gate) await state.gate;
      const q = new URL(request.url).searchParams.get('q') ?? '';
      const lang = /language:"?([^"\s]+)"?/.exec(q)?.[1]?.toLowerCase();
      const minStars = Number(/stars:>=(\d+)/.exec(q)?.[1] ?? 0);
      const items = state.repos.filter((r) => r.language.toLowerCase() === lang && r.stars >= minStars).map(repoItem);
      return HttpResponse.json({ total_count: items.length, incomplete_results: false, items });
    }),
    http.get(`${API}/search/issues`, ({ request }) => {
      record(request);
      hits.searchIssues++;
      if (state.rateLimitIssues)
        return HttpResponse.json(
          { message: 'API rate limit exceeded for user.' },
          { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600) } },
        );
      const q = new URL(request.url).searchParams.get('q') ?? '';
      let repos = [...q.matchAll(/repo:(\S+)/g)].map((m) => m[1].toLowerCase());
      if (repos.length === 0) {
        const lang = /language:"?([^"\s]+)"?/.exec(q)?.[1]?.toLowerCase(); // a language-wide search
        repos = [...state.repos, ...(state.hiddenRepos ?? [])].filter((r) => r.language.toLowerCase() === lang).map((r) => fullName(r).toLowerCase());
      }
      const wanted = /label:(.+)$/.exec(q)?.[1]?.replace(/"/g, '').toLowerCase().split(',');
      const items = state.issues
        .filter((i) => repos.includes(i.repo.toLowerCase()) && (i.state ?? 'open') === 'open' && !i.assigned)
        .filter((i) => !wanted || (i.labels ?? []).some((l) => wanted.includes(String(l).toLowerCase())))
        .map(issueItem);
      // A pull request in the results must be ignored by the job
      items.push({ ...issueItem({ repo: state.issues[0]?.repo ?? 'x/y', number: 999, title: 'A PR', labels: [] }), pull_request: {} } as never);
      return HttpResponse.json({ total_count: items.length, incomplete_results: false, items });
    }),
    http.post(`${API}/graphql`, async ({ request }) => {
      record(request);
      hits.graphql++;
      const body = (await request.json()) as { query: string; variables?: { ids?: string[] } };
      if (body.query.includes('nodes(ids')) {
        const nodes = (body.variables?.ids ?? []).map((id) => {
          const issue = state.issues.find((i) => nodeIdOf(i) === id);
          if (!issue) return null;
          return {
            id,
            comments: {
              nodes: [
                ...Array.from({ length: issue.claimComments ?? 0 }, () => ({ body: 'Hi! Can I work on this?' })),
                { body: 'Thanks for reporting.' },
              ],
            },
            timelineItems: { nodes: Array.from({ length: issue.openLinkedPrs ?? 0 }, () => ({ source: { state: 'OPEN' } })) },
          };
        });
        return HttpResponse.json({ data: { nodes, rateLimit: { cost: 1, remaining: 4999, resetAt: '' } } });
      }
      if (state.detailsGate) await state.detailsGate;
      const data: Record<string, unknown> = { rateLimit: { cost: 1, remaining: 4999, resetAt: '' } };
      for (const m of body.query.matchAll(/r(\d+): repository\(owner: "([^"]+)", name: "([^"]+)"\)/g)) {
        const repo = state.repos.find((r) => r.owner === m[2] && r.name === m[3]);
        data[`r${m[1]}`] = repo ? repoDetails(repo) : null;
      }
      return HttpResponse.json({ data });
    }),
    http.get(`${API}/repos/:owner/:repo/contributors`, ({ request }) => {
      record(request);
      hits.rest++;
      return HttpResponse.json([{ login: 'a' }], { headers: { link: `<${request.url.split('?')[0]}?per_page=1&page=42>; rel="last"` } });
    }),
    http.get(`${API}/repos/:owner/:repo/issues/:number`, ({ request, params }) => {
      record(request);
      hits.rest++;
      const issue = state.issues.find((i) => i.repo === `${params.owner}/${params.repo}` && i.number === Number(params.number));
      if (!issue) return HttpResponse.json({ message: 'Not Found' }, { status: 404 });
      return HttpResponse.json({ ...issueItem(issue), state: issue.state ?? 'open' });
    }),
    http.get(`${API}/repos/:owner/:repo`, ({ request, params }) => {
      record(request);
      hits.rest++;
      const hit = (state.hiddenRepos ?? []).find((r) => fullName(r).toLowerCase() === `${params.owner}/${params.repo}`.toLowerCase());
      if (hit) return HttpResponse.json(repoItem(hit));
      return HttpResponse.json({ message: 'Not Found' }, { status: 404 }); // starter repos: not in this fake
    }),
  ];

  const total = () => hits.searchRepos + hits.searchIssues + hits.graphql + hits.rest;
  return { handlers, hits, total, authHeaders, state };
}
