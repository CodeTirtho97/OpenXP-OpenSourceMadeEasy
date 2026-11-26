// ALL GitHub search/GraphQL query strings live in this file (plan rule #9).
// Verified against the GitHub docs on 2026-11-26: repo:, is:issue, is:open, no:assignee, -linked:pr,
// good-first-issues:>N, help-wanted-issues:>N, pushed:>, archived:false, topic:, language:, stars:>=.
// Search limits: 256 chars (docs: "not including operators or qualifiers"), max 5 AND/OR/NOT operators.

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

export function issueSearchQuery(repoFullNames: string[]): string {
  return `${repoFullNames.map((r) => `repo:${r}`).join(' ')} ${ISSUE_SUFFIX}`;
}

/** Splits repos into batches whose issue-search query stays within maxChars. Pure; order-preserving. */
export function batchReposByQueryLength(repoFullNames: string[], maxChars: number): string[][] {
  const batches: string[][] = [];
  let current: string[] = [];
  for (const repo of repoFullNames) {
    const candidate = [...current, repo];
    if (current.length > 0 && issueSearchQuery(candidate).length > maxChars) {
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

export function authoredIssuesQuery(login: string): string {
  return `is:issue author:${login} -user:${login}`;
}

function quoteIfNeeded(value: string): string {
  return /\s/.test(value) ? `"${value}"` : value;
}
