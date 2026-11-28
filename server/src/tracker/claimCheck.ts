import type { Types } from 'mongoose';
import type { GitHubClient } from '../github/client.js';
import { CLAIM_CHECK_QUERY } from '../github/queries.js';
import { ACTIVE_STATES, Claim, type ClaimState } from '../models/Claim.js';
import { limitsFor } from '../plans/plans.js';
import type { PlanName } from '../config/index.js';

/** Re-check a claim at most this often, unless forced (Sync now). */
export const CHECK_EVERY_MS = 15 * 60_000;
const BATCH = 50;
// Comment authors whose reply counts as a go-ahead
const MAINTAINERS = ['OWNER', 'MEMBER', 'COLLABORATOR'];

type GqlPr = {
  number: number;
  url: string;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  createdAt: string;
  reviewDecision: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | null;
  additions: number;
  deletions: number;
  changedFiles: number;
  author: { login: string } | null;
  repository: { nameWithOwner: string };
  commits: { nodes: { commit: { statusCheckRollup: { state: string } | null } }[] };
};
export type GqlClaimIssue = {
  id: string;
  state: 'OPEN' | 'CLOSED';
  assignees: { nodes: { login: string }[] };
  comments: { nodes: { author: { login: string } | null; authorAssociation: string; createdAt: string; url: string }[] };
  timelineItems: {
    nodes: ({ __typename: 'AssignedEvent'; createdAt: string; assignee: { login?: string } | null } | { __typename: 'CrossReferencedEvent'; source: GqlPr | Record<string, never> } | { __typename: 'ConnectedEvent'; subject: GqlPr | Record<string, never> })[];
  };
};

export interface ClaimEvidence {
  /** Your first comment on the issue */
  asked: { at: string; url: string } | null;
  /** You were assigned, or a maintainer replied after your comment */
  goAhead: { kind: 'assigned'; at: string | null } | { kind: 'reply'; at: string; url: string; by: string } | null;
  /** Your PR that references the issue (the open one if there is one, else the latest) */
  pr: {
    repo: string;
    number: number;
    url: string;
    state: 'OPEN' | 'CLOSED' | 'MERGED';
    review: 'APPROVED' | 'CHANGES_REQUESTED' | 'WAITING' | null;
    checks: 'passing' | 'failing' | 'running' | null;
    additions: number;
    deletions: number;
    files: number;
  } | null;
  issueOpen: boolean;
  checkedAt: string;
}

const same = (a: string | null | undefined, b: string) => (a ?? '').toLowerCase() === b.toLowerCase();
const CHECKS: Record<string, 'passing' | 'failing' | 'running'> = { SUCCESS: 'passing', FAILURE: 'failing', ERROR: 'failing', PENDING: 'running', EXPECTED: 'running' };

/** Reads one issue's comments, assignees and linked PRs into the evidence for each step. Pure. */
export function evidenceFrom(node: GqlClaimIssue, login: string, now: Date): ClaimEvidence {
  const comments = [...node.comments.nodes].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const mine = comments.find((c) => same(c.author?.login, login));
  const asked = mine ? { at: mine.createdAt, url: mine.url } : null;

  let goAhead: ClaimEvidence['goAhead'] = null;
  if (node.assignees.nodes.some((a) => same(a.login, login))) {
    const ev = node.timelineItems.nodes.filter((n) => n.__typename === 'AssignedEvent' && same(n.assignee?.login, login)).at(-1) as { createdAt: string } | undefined;
    goAhead = { kind: 'assigned', at: ev?.createdAt ?? null };
  } else if (asked) {
    const reply = comments.find((c) => Date.parse(c.createdAt) > Date.parse(asked.at) && !same(c.author?.login, login) && MAINTAINERS.includes(c.authorAssociation));
    if (reply) goAhead = { kind: 'reply', at: reply.createdAt, url: reply.url, by: reply.author?.login ?? 'a maintainer' };
  }

  const prs = node.timelineItems.nodes
    .map((n) => (n.__typename === 'CrossReferencedEvent' ? n.source : n.__typename === 'ConnectedEvent' ? n.subject : null))
    .filter((p): p is GqlPr => Boolean(p && 'number' in p && same(p.author?.login, login)));
  const best = prs.find((p) => p.state === 'OPEN') ?? prs.find((p) => p.state === 'MERGED') ?? prs.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  const rollup = best?.commits.nodes[0]?.commit.statusCheckRollup?.state;

  return {
    asked,
    goAhead,
    pr: best
      ? {
          repo: best.repository.nameWithOwner,
          number: best.number,
          url: best.url,
          state: best.state,
          review: best.reviewDecision === 'REVIEW_REQUIRED' ? 'WAITING' : best.reviewDecision,
          checks: rollup ? (CHECKS[rollup] ?? null) : null,
          additions: best.additions,
          deletions: best.deletions,
          files: best.changedFiles,
        }
      : null,
    issueOpen: node.state === 'OPEN',
    checkedAt: now.toISOString(),
  };
}

const RANK: Partial<Record<ClaimState, number>> = { WATCHING: 0, COMMENTED: 1, ASSIGNED: 2, PR_OPEN: 3, CHANGES_REQUESTED: 3 };

/** Where the evidence says a claim has got to (never merged/closed: PR sync does that, with the XP). */
export function stateFromEvidence(ev: ClaimEvidence): ClaimState | null {
  if (ev.pr?.state === 'OPEN') return ev.pr.review === 'CHANGES_REQUESTED' ? 'CHANGES_REQUESTED' : 'PR_OPEN';
  if (ev.goAhead) return 'ASSIGNED';
  if (ev.asked) return 'COMMENTED';
  return null;
}

/**
 * Checks the user's open claims on GitHub (read-only, with their own token) and stores what it finds.
 * A claim moves forward when the evidence is further along than its state; it never moves back, and a move that
 * needs a free slot is skipped when the plan has none. Claims checked in the last 15 minutes are skipped unless forced.
 */
export async function checkClaims(user: { _id: Types.ObjectId; login: string }, plan: PlanName, gh: GitHubClient, opts: { force?: boolean; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const open = await Claim.find({ userId: user._id, state: { $nin: ['MERGED', 'CLOSED'] } });
  const due = open.filter((c) => c.issueRef.nodeId && (opts.force || !c.evidence?.checkedAt || now.getTime() - Date.parse(c.evidence.checkedAt) >= CHECK_EVERY_MS));
  const limit = limitsFor(plan).maxActiveClaims;
  let active = open.filter((c) => ACTIVE_STATES.includes(c.state as ClaimState)).length;
  let moved = 0;

  for (let i = 0; i < due.length; i += BATCH) {
    const batch = due.slice(i, i + BATCH);
    const res = await gh.graphql<{ nodes: (GqlClaimIssue | null)[] }>(CLAIM_CHECK_QUERY, { ids: batch.map((c) => c.issueRef.nodeId) });
    for (const [j, claim] of batch.entries()) {
      const node = res.nodes[j];
      if (!node) continue; // deleted or hidden issue: keep what we had
      const ev = evidenceFrom(node, user.login, now);
      claim.evidence = ev;

      const from = claim.state as ClaimState;
      const to = stateFromEvidence(ev);
      const forward = to && to !== from && ((RANK[to] ?? 0) > (RANK[from] ?? 0) || (RANK[to] === 3 && RANK[from] === 3));
      const needsSlot = to && !ACTIVE_STATES.includes(from) && ACTIVE_STATES.includes(to);
      if (forward && !(needsSlot && limit !== null && active >= limit)) {
        claim.state = to;
        claim.history.push({ state: to, at: now, by: 'check' });
        if (needsSlot) active++;
        moved++;
      }
      await claim.save();
    }
  }
  return { checked: due.length, moved };
}
