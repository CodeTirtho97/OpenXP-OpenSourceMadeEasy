// ALL GitHub search/GraphQL query strings live in this file (plan rule #9).
// Verified against the GitHub docs on 2026-11-26: repo:, is:issue, is:open, no:assignee, -linked:pr,
// good-first-issues:>N, help-wanted-issues:>N, pushed:>, archived:false, topic:, language:, stars:>=.
// Search limits: 256 chars (docs: "not including operators or qualifiers"), max 5 AND/OR/NOT operators.
// Verified live 2026-11-27: an issue search with 30 `repo:` qualifiers (732 chars) works, so batches are
// limited by repo count (cache.json maxReposPerIssueQuery) with a generous character safety cap.

export type RepoLabelQualifier = 'good-first-issues' | 'help-wanted-issues';

export interface RepoSearchParams {
  language: string;
  minStars: number;
  /** Optional upper bound, to search a star range (`stars:min..max`). */
  maxStars?: number;
  /** ISO date (YYYY-MM-DD): only repos pushed after this. */
  pushedAfter: string;
  qualifier: RepoLabelQualifier;
  topic?: string;
}

/** The GitHub repo search query for one language, star range and recent-activity window. */
export function repoSearchQuery(p: RepoSearchParams): string {
  const parts = [
    `language:${quoteIfNeeded(p.language)}`,
    p.maxStars === undefined ? `stars:>=${p.minStars}` : `stars:${p.minStars}..${p.maxStars}`,
    `pushed:>${p.pushedAfter}`,
    'archived:false',
    `${p.qualifier}:>2`,
  ];
  if (p.topic) parts.push(`topic:${p.topic}`);
  return parts.join(' ');
}

const ISSUE_SUFFIX = 'is:issue is:open no:assignee -linked:pr';

/**
 * Labels worth a dedicated issue pass: GitHub's default labels plus the ones the classifier scores
 * (see classifier.json). Within one `label:` qualifier a comma means OR. Repo search only supports the
 * good-first-issues / help-wanted-issues qualifiers, so these apply to issue search only.
 */
export const DISCOVERY_LABELS = [
  'good first issue',
  'help wanted',
  'bug',
  'enhancement',
  'documentation',
  'performance',
  'refactor',
  'security',
  'tests',
  'beginner',
] as const;

/** The GitHub issue search query for a batch of repos: open, unassigned issues with no linked PR. */
export function issueSearchQuery(repoFullNames: string[], labels: readonly string[] = []): string {
  return `${repoFullNames.map((r) => `repo:${r}`).join(' ')} ${ISSUE_SUFFIX}${labels.length ? ` ${labelClause(labels)}` : ''}`;
}

const labelClause = (labels: readonly string[]) => `label:${labels.map((l) => (/\s/.test(l) ? `"${l}"` : l)).join(',')}`;

/** Fallback widening: labelled open issues in any repo of this language that was updated recently. */
export function labelledIssueSearchQuery(language: string, labels: readonly string[], updatedAfter: string): string {
  return `language:${quoteIfNeeded(language)} ${ISSUE_SUFFIX} updated:>${updatedAfter} ${labelClause(labels)}`;
}

/** Splits repos into batches of at most maxRepos whose issue-search query stays within maxChars. Pure; order-preserving. */
export function batchReposByQueryLength(repoFullNames: string[], maxChars: number, maxRepos = Number.POSITIVE_INFINITY): string[][] {
  const batches: string[][] = [];
  let current: string[] = [];
  for (const repo of repoFullNames) {
    const candidate = [...current, repo];
    if (current.length > 0 && (candidate.length > maxRepos || issueSearchQuery(candidate).length > maxChars)) {
      batches.push(current);
      current = [repo];
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) batches.push(current);
  return batches; // a single over-long repo name still gets its own batch
}

/** PRs the user authored in repos they don't own (PR sync, GSoC meter). */
export function authoredPrsQuery(login: string, updatedAfter?: string): string {
  const base = `is:pr author:${login} -user:${login}`;
  return updatedAfter ? `${base} updated:>${updatedAfter}` : base;
}

/** Search query for issues a user opened in repos they don't own (for the GSoC meter). */
export function authoredIssuesQuery(login: string): string {
  return `is:issue author:${login} -user:${login}`;
}

function quoteIfNeeded(value: string): string {
  return /\s/.test(value) ? `"${value}"` : value;
}

// ---------------------------------------------------------------------------------------------
// GraphQL. Fields verified live 2026-11-27 (contributingGuidelines and codeOfConduct replace the
// REST community-profile call; contributingGuidelines also covers .github/ and docs/ locations).

const REPO_DETAIL_FIELDS = `
  stargazerCount forkCount pushedAt isArchived description
  licenseInfo { spdxId }
  primaryLanguage { name }
  languages(first: 5, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } }
  repositoryTopics(first: 10) { nodes { topic { name } } }
  codeOfConduct { name }
  contributingGuidelines { body url }
  workflows: object(expression: "HEAD:.github/workflows") { __typename }
  docsDir: object(expression: "HEAD:docs") { __typename }
  pkg: object(expression: "HEAD:package.json") { ... on Blob { text } }
  pom: object(expression: "HEAD:pom.xml") { ... on Blob { text } }
  req: object(expression: "HEAD:requirements.txt") { ... on Blob { text } }
  pullRequests(last: 30, states: [MERGED, CLOSED]) {
    nodes {
      createdAt mergedAt author { login __typename }
      comments(first: 5) { nodes { createdAt author { login __typename } } }
      reviews(first: 5) { nodes { createdAt author { login __typename } } }
    }
  }`;

/** One aliased query for several repos: r0, r1, … plus the rate-limit cost. */
export function repoDetailsQuery(repos: { owner: string; name: string }[]): string {
  const parts = repos.map((r, i) => `r${i}: repository(owner: ${JSON.stringify(r.owner)}, name: ${JSON.stringify(r.name)}) {${REPO_DETAIL_FIELDS}\n}`);
  return `query {\n${parts.join('\n')}\nrateLimit { cost remaining resetAt }\n}`;
}

/**
 * Evidence for the Tracker's steps, for several claimed issues by node id: who commented (and when, with links),
 * who is assigned, and every PR that references the issue (with its review decision, size and CI state).
 */
export const CLAIM_CHECK_QUERY = `
query($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on Issue {
      id
      state
      assignees(first: 10) { nodes { login } }
      comments(last: 60) { nodes { author { login } authorAssociation createdAt url } }
      timelineItems(itemTypes: [ASSIGNED_EVENT, CROSS_REFERENCED_EVENT, CONNECTED_EVENT], last: 40) {
        nodes {
          __typename
          ... on AssignedEvent { createdAt assignee { ... on User { login } } }
          ... on CrossReferencedEvent { source { ...ClaimPr } }
          ... on ConnectedEvent { subject { ...ClaimPr } }
        }
      }
    }
  }
  rateLimit { cost remaining resetAt }
}
fragment ClaimPr on PullRequest {
  number url state createdAt reviewDecision additions deletions changedFiles
  author { login }
  repository { nameWithOwner }
  commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
}`;

/** Competition signals for issues, by node id (claim comments and PRs that mention the issue). */
export const ISSUE_COMPETITION_QUERY = `
query($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on Issue {
      id
      comments(last: 20) { nodes { body } }
      timelineItems(itemTypes: [CROSS_REFERENCED_EVENT], first: 20) {
        nodes { ... on CrossReferencedEvent { source { ... on PullRequest { state } } } }
      }
    }
  }
  rateLimit { cost remaining resetAt }
}`;
