// Pure mapping from GitHub API shapes to our models. No I/O.
import { githubConfig, techDetection, type GithubConfig } from '../config/index.js';

// ---------- GraphQL shapes (only the fields we ask for in queries.ts) ----------

export type GqlAuthor = { login: string; __typename: string } | null;

export interface GqlPr {
  createdAt: string;
  mergedAt: string | null;
  author: GqlAuthor;
  comments: { nodes: { createdAt: string; author: GqlAuthor }[] };
  reviews: { nodes: { createdAt: string; author: GqlAuthor }[] };
}

export interface GqlRepoDetails {
  stargazerCount: number;
  forkCount: number;
  pushedAt: string | null;
  isArchived: boolean;
  description: string | null;
  licenseInfo: { spdxId: string | null } | null;
  primaryLanguage: { name: string } | null;
  languages: { edges: { size: number; node: { name: string } }[] };
  repositoryTopics: { nodes: { topic: { name: string } }[] };
  codeOfConduct: { name: string } | null;
  contributingGuidelines: { body: string | null; url: string | null } | null;
  workflows: { __typename: string } | null;
  docsDir?: { __typename: string } | null;
  pkg: { text: string | null } | null;
  pom: { text: string | null } | null;
  req: { text: string | null } | null;
  pullRequests: { nodes: GqlPr[] };
}

export interface GqlIssueCompetition {
  id: string;
  comments: { nodes: { body: string }[] };
  timelineItems: { nodes: { source?: { state?: string } | null }[] };
}

// ---------- REST search shapes (subset) ----------

export interface RestRepoItem {
  node_id: string;
  full_name: string;
  owner: { login: string } | null;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  license: { spdx_id?: string | null } | null;
  language: string | null;
  topics?: string[];
  pushed_at: string | null;
  archived: boolean;
  open_issues_count?: number;
  homepage?: string | null;
  default_branch?: string;
  has_discussions?: boolean;
  created_at?: string;
}

export interface RestIssueItem {
  node_id: string;
  number: number;
  title: string;
  body?: string | null;
  html_url: string;
  state: string;
  labels: (string | { name?: string })[];
  comments: number;
  assignee?: unknown;
  assignees?: unknown[] | null;
  created_at: string;
  updated_at: string;
  repository_url: string;
  pull_request?: unknown;
  user?: { login?: string } | null;
  author_association?: string;
  reactions?: { total_count?: number } | null;
  milestone?: { title?: string } | null;
  locked?: boolean;
}

// ---------- Mappers ----------

const MAX_BODY = 20_000;

/** Maps a GitHub repo search result to the fields stored on a Repo. */
export function mapRepoSearchItem(item: RestRepoItem) {
  return {
    nodeId: item.node_id,
    fullName: item.full_name,
    fullNameLower: item.full_name.toLowerCase(),
    owner: item.owner?.login ?? item.full_name.split('/')[0],
    description: item.description ?? undefined,
    stars: item.stargazers_count,
    forks: item.forks_count,
    license: item.license?.spdx_id ?? undefined,
    primaryLanguage: item.language ?? undefined,
    topics: item.topics ?? [],
    pushedAt: item.pushed_at ? new Date(item.pushed_at) : undefined,
    isArchived: item.archived,
    openIssuesCount: item.open_issues_count,
    homepage: item.homepage || undefined,
    defaultBranch: item.default_branch,
    hasDiscussions: item.has_discussions,
    createdAtGh: item.created_at ? new Date(item.created_at) : undefined,
  };
}

/** The "owner/name" of the repo an issue search result belongs to. */
export function repoFullNameOfIssue(item: Pick<RestIssueItem, 'repository_url'>): string {
  return item.repository_url.split('/repos/')[1] ?? '';
}

/** Maps a GitHub issue search result to the fields stored on an Issue (body trimmed to MAX_BODY). */
export function mapIssueSearchItem(item: RestIssueItem) {
  return {
    nodeId: item.node_id,
    number: item.number,
    title: item.title,
    body: (item.body ?? '').slice(0, MAX_BODY),
    url: item.html_url,
    state: item.state === 'closed' ? ('closed' as const) : ('open' as const),
    rawLabels: item.labels.map((l) => (typeof l === 'string' ? l : (l.name ?? ''))).filter(Boolean),
    commentsCount: item.comments,
    isAssigned: Boolean(item.assignee) || (item.assignees?.length ?? 0) > 0,
    createdAtGh: new Date(item.created_at),
    updatedAtGh: new Date(item.updated_at),
    authorLogin: item.user?.login,
    authorAssociation: item.author_association,
    reactionsCount: item.reactions?.total_count ?? 0,
    milestone: item.milestone?.title,
    isLocked: item.locked ?? false,
  };
}

/** Bots never count: deleted users (null), GitHub App bots, `*[bot]` logins and the configured list. */
export function isBot(author: GqlAuthor, cfg: GithubConfig = githubConfig): boolean {
  if (!author) return true;
  if (author.__typename === 'Bot') return true;
  const login = author.login.toLowerCase();
  if (login.endsWith('[bot]')) return true;
  return cfg.botLogins.includes(login.replace(/\[bot\]$/, ''));
}

const MIN_SAMPLES = 5;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Merge rate and median first-reply time over human-authored PRs; null with fewer than 5 samples. */
export function prStats(prs: GqlPr[], cfg: GithubConfig = githubConfig): { mergeRate: number | null; medianReplyHours: number | null } {
  const human = prs.filter((p) => !isBot(p.author, cfg));
  const mergeRate = human.length >= MIN_SAMPLES ? human.filter((p) => p.mergedAt).length / human.length : null;

  const replyHours: number[] = [];
  for (const pr of human) {
    const authorLogin = pr.author!.login;
    const replies = [...pr.comments.nodes, ...pr.reviews.nodes]
      .filter((r) => !isBot(r.author, cfg) && r.author!.login !== authorLogin)
      .map((r) => new Date(r.createdAt).getTime());
    if (replies.length === 0) continue;
    replyHours.push(Math.max(0, (Math.min(...replies) - new Date(pr.createdAt).getTime()) / 3_600_000));
  }
  return { mergeRate, medianReplyHours: replyHours.length >= MIN_SAMPLES ? median(replyHours) : null };
}

/** Tech used by a repo, from dependency files (substring match), topics and CI presence. */
export function detectTech(
  input: { files: Record<string, string | null | undefined>; topics: string[]; hasWorkflows: boolean },
  rules: Record<string, Record<string, string>> = techDetection,
): string[] {
  const found = new Set<string>();
  for (const [file, patterns] of Object.entries(rules)) {
    if (file === 'topics') continue;
    const text = input.files[file];
    if (!text) continue;
    for (const [needle, tech] of Object.entries(patterns)) if (text.includes(needle)) found.add(tech);
  }
  for (const topic of input.topics) {
    const tech = rules.topics?.[topic];
    if (tech) found.add(tech);
  }
  if (input.hasWorkflows) found.add('github-actions');
  if (input.files['package.json']) found.add('node');
  return [...found].sort();
}

/** Whether a CONTRIBUTING guide mentions AI-generated contributions (MENTIONED / NONE / UNKNOWN). */
export function aiPolicyFrom(contributingText: string | null | undefined, cfg: GithubConfig = githubConfig): 'NONE' | 'MENTIONED' | 'UNKNOWN' {
  if (!contributingText) return 'UNKNOWN';
  return new RegExp(cfg.aiPolicyPattern, 'i').test(contributingText) ? 'MENTIONED' : 'NONE';
}

/** Everything we store about a repo from its GraphQL details (health is computed separately). */
export function mapRepoDetails(d: GqlRepoDetails, cfg: GithubConfig = githubConfig) {
  const topics = d.repositoryTopics.nodes.map((n) => n.topic.name);
  const contributing = d.contributingGuidelines?.body ?? null;
  return {
    stars: d.stargazerCount,
    forks: d.forkCount,
    description: d.description ?? undefined,
    license: d.licenseInfo?.spdxId ?? undefined,
    primaryLanguage: d.primaryLanguage?.name ?? undefined,
    languages: d.languages.edges.map((e) => ({ name: e.node.name, bytes: e.size })),
    topics,
    detectedTech: detectTech({
      files: { 'package.json': d.pkg?.text, 'pom.xml': d.pom?.text, 'requirements.txt': d.req?.text },
      topics,
      hasWorkflows: Boolean(d.workflows),
    }),
    pushedAt: d.pushedAt ? new Date(d.pushedAt) : undefined,
    isArchived: d.isArchived,
    hasContributing: Boolean(contributing),
    contributingUrl: d.contributingGuidelines?.url ?? undefined,
    hasCoc: Boolean(d.codeOfConduct),
    hasCi: Boolean(d.workflows),
    hasDocsFolder: d.docsDir?.__typename === 'Tree',
    aiPolicy: aiPolicyFrom(contributing, cfg),
    ...prStats(d.pullRequests.nodes, cfg),
  };
}

/** How contested an issue is: "can I work on this?" comments and open PRs that mention it. */
export function competitionFrom(node: GqlIssueCompetition, cfg: GithubConfig = githubConfig) {
  const claim = new RegExp(cfg.claimCommentPattern, 'i');
  return {
    claimComments: node.comments.nodes.filter((c) => claim.test(c.body ?? '')).length,
    linkedPrAttempts: node.timelineItems.nodes.filter((n) => n.source?.state === 'OPEN').length,
  };
}

/** The repo fields copied onto every issue for filtering/sorting without a join. */
export function repoSnapshot(r: {
  fullName: string;
  owner: string;
  stars?: number | null;
  forks?: number | null;
  license?: string | null;
  primaryLanguage?: string | null;
  languages?: { name?: string | null }[] | null;
  detectedTech?: string[] | null;
  pushedAt?: Date | null;
  health?: number | null;
  mergeRate?: number | null;
  medianReplyHours?: number | null;
  hasContributing?: boolean | null;
  hasCoc?: boolean | null;
  hasCi?: boolean | null;
  aiPolicy?: string | null;
  isPractice?: boolean | null;
  contributingUrl?: string | null;
}) {
  return {
    fullName: r.fullName,
    owner: r.owner,
    stars: r.stars ?? 0,
    forks: r.forks ?? 0,
    license: r.license ?? undefined,
    primaryLanguage: r.primaryLanguage ?? undefined,
    topLanguages: (r.languages ?? []).slice(0, 3).map((l) => l.name ?? '').filter(Boolean),
    detectedTech: r.detectedTech ?? [],
    pushedAt: r.pushedAt ?? undefined,
    health: r.health ?? undefined,
    mergeRate: r.mergeRate ?? undefined,
    medianReplyHours: r.medianReplyHours ?? undefined,
    hasContributing: r.hasContributing ?? false,
    hasCoc: r.hasCoc ?? false,
    hasCi: r.hasCi ?? false,
    aiPolicy: r.aiPolicy ?? 'UNKNOWN',
    isPractice: r.isPractice ?? false,
    contributingUrl: r.contributingUrl ?? undefined,
  };
}
