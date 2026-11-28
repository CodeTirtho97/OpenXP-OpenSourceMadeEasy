import { http, HttpResponse } from 'msw';

const API = 'https://api.github.com';

export interface FakePull {
  repo: string; // owner/name
  number: number;
  title: string;
  body?: string;
  author?: string;
  state?: 'open' | 'closed';
  mergedAt?: string | null;
  /** Who merged it (default: a maintainer, i.e. someone else) */
  mergedBy?: string;
  updatedAt?: string;
  files?: string[];
  reviews?: { state: string; user: string; at: string }[];
  stars?: number;
}

export interface FakeCommit {
  repo: string;
  sha: string;
  author: string;
  message: string;
  onDefaultBranch: boolean;
}

/** A tiny GitHub for PR sync tests: PR search, PR details/files/reviews, commits, compare, repos. */
export function fakePulls(state: { pulls: FakePull[]; commits?: FakeCommit[]; issuesOpened?: number; login: string; /** owner/name of repos the user administers */ adminRepos?: string[] }) {
  const searches: string[] = [];
  let calls = 0;
  const pr = (repo: string, n: number) => state.pulls.find((p) => p.repo.toLowerCase() === repo.toLowerCase() && p.number === n);

  const handlers = [
    http.get(`${API}/search/issues`, ({ request }) => {
      calls++;
      const q = new URL(request.url).searchParams.get('q') ?? '';
      searches.push(q);
      if (q.includes('is:issue')) return HttpResponse.json({ total_count: state.issuesOpened ?? 0, incomplete_results: false, items: [] });
      const since = /updated:>(\S+)/.exec(q)?.[1];
      const items = state.pulls
        .filter((p) => (p.author ?? state.login) === state.login)
        .filter((p) => !since || new Date(p.updatedAt ?? 0) > new Date(since))
        .map((p) => ({ number: p.number, repository_url: `${API}/repos/${p.repo}`, pull_request: {} }));
      return HttpResponse.json({ total_count: items.length, incomplete_results: false, items });
    }),
    http.get(`${API}/repos/:o/:r/pulls/:n/files`, ({ params }) => {
      calls++;
      const p = pr(`${params.o}/${params.r}`, Number(params.n))!;
      return HttpResponse.json((p.files ?? ['src/index.ts']).map((filename) => ({ filename })));
    }),
    http.get(`${API}/repos/:o/:r/pulls/:n/reviews`, ({ params }) => {
      calls++;
      const p = pr(`${params.o}/${params.r}`, Number(params.n))!;
      return HttpResponse.json((p.reviews ?? []).map((r) => ({ state: r.state, user: { login: r.user }, submitted_at: r.at })));
    }),
    http.get(`${API}/repos/:o/:r/pulls/:n`, ({ params }) => {
      calls++;
      const p = pr(`${params.o}/${params.r}`, Number(params.n));
      if (!p) return HttpResponse.json({ message: 'Not Found' }, { status: 404 });
      return HttpResponse.json({
        number: p.number,
        title: p.title,
        body: p.body ?? '',
        state: p.mergedAt ? 'closed' : (p.state ?? 'open'),
        merged_at: p.mergedAt ?? null,
        merged_by: p.mergedAt ? { login: p.mergedBy ?? 'maintainer' } : null,
        html_url: `https://github.com/${p.repo}/pull/${p.number}`,
        user: { login: p.author ?? state.login },
        additions: 10,
        deletions: 2,
        changed_files: (p.files ?? ['x']).length,
        base: { repo: { full_name: p.repo, stargazers_count: p.stars ?? 1000 } },
      });
    }),
    http.get(`${API}/repos/:o/:r/commits/:sha`, ({ params }) => {
      calls++;
      const c = (state.commits ?? []).find((x) => x.repo === `${params.o}/${params.r}` && x.sha.startsWith(String(params.sha)));
      if (!c) return HttpResponse.json({ message: 'No commit found' }, { status: 422 });
      return HttpResponse.json({
        sha: c.sha,
        html_url: `https://github.com/${c.repo}/commit/${c.sha}`,
        author: { login: c.author },
        commit: { message: c.message, author: { date: '2026-11-20T10:00:00Z' }, committer: { date: '2026-11-20T10:00:00Z' } },
      });
    }),
    http.get(`${API}/repos/:o/:r/compare/:basehead`, ({ params }) => {
      calls++;
      const sha = String(params.basehead).split('...')[1];
      const c = (state.commits ?? []).find((x) => x.sha === sha);
      return HttpResponse.json({ status: c?.onDefaultBranch ? 'behind' : 'ahead' });
    }),
    http.get(`${API}/repos/:o/:r`, ({ params }) => {
      calls++;
      const full = `${params.o}/${params.r}`
      return HttpResponse.json({ full_name: full, default_branch: 'main', stargazers_count: 1000, owner: { login: String(params.o) }, permissions: { admin: (state.adminRepos ?? []).includes(full), push: false, pull: true } });
    }),
  ];
  return { handlers, searches, calls: () => calls };
}
