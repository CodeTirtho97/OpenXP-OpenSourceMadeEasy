import { Router } from 'express';
import { isValidObjectId, type Types } from 'mongoose';
import { z } from 'zod';
import type { CacheConfig } from '../config/index.js';
import type { GitHubClient } from '../github/client.js';
import { PullRequest } from '../models/PullRequest.js';
import { WatchedPr } from '../models/WatchedPr.js';
import { limitsFor } from '../plans/plans.js';
import { githubFailure } from './prs.js';

const bodySchema = z.object({ link: z.string().trim().min(3).max(300) });

const PR_URL = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)(?:[/?#].*)?$/i;
const PR_SHORT = /^([\w.-]+)\/([\w.-]+)#(\d+)$/;

/** A pull request link (or `owner/name#123`) → its repo and number; anything else is null. */
export function parsePrLink(input: string): { owner: string; repo: string; number: number } | null {
  const m = input.trim().match(PR_URL) ?? input.trim().match(PR_SHORT);
  return m ? { owner: m[1], repo: m[2], number: Number(m[3]) } : null;
}

type Pull = Awaited<ReturnType<GitHubClient['getPull']>>;

/** What we keep of a pull request, from GitHub's answer. */
export function snapshotOf(pull: Pull, now: Date) {
  const state = pull.merged_at || pull.merged ? 'MERGED' : pull.state === 'closed' ? 'CLOSED' : pull.draft ? 'DRAFT' : 'OPEN';
  return {
    repoFullName: pull.base.repo.full_name,
    repoLower: pull.base.repo.full_name.toLowerCase(),
    number: pull.number,
    url: pull.html_url,
    title: pull.title,
    state,
    author: pull.user?.login,
    comments: (pull.comments ?? 0) + (pull.review_comments ?? 0),
    changedFiles: pull.changed_files,
    mergedAt: pull.merged_at ? new Date(pull.merged_at) : undefined,
    prUpdatedAt: pull.updated_at ? new Date(pull.updated_at) : undefined,
    checkedAt: now,
    unavailable: false,
  } as const;
}

type Tracked = Pick<InstanceType<typeof PullRequest>, 'state' | 'mergedAt' | 'repoFullName' | 'number'>;

const keyOf = (repo: string, n: number) => `${repo.toLowerCase()}#${n}`;

/** The player's own tracked pull requests (Racing / Finished), by repo#number. */
async function trackedFor(userId: Types.ObjectId, docs: { number: number }[]): Promise<Map<string, Tracked>> {
  if (docs.length === 0) return new Map();
  const rows = await PullRequest.find({ userId, number: { $in: docs.map((d) => d.number) } }, 'state mergedAt repoFullName number').lean();
  return new Map(rows.map((r) => [keyOf(r.repoFullName, r.number), r]));
}

/** When the Tracker already follows this pull request, it is the one source of truth, so both tabs always agree. */
const view = (d: InstanceType<typeof WatchedPr>, t?: Tracked) => ({
  id: String(d._id),
  repoFullName: d.repoFullName,
  number: d.number,
  url: d.url,
  title: d.title,
  state: t ? t.state : d.state,
  tracked: Boolean(t),
  author: d.author ?? null,
  comments: d.comments ?? 0,
  changedFiles: d.changedFiles ?? null,
  mergedAt: (t ? t.mergedAt : d.mergedAt) ?? null,
  prUpdatedAt: d.prUpdatedAt ?? null,
  checkedAt: d.checkedAt,
  unavailable: d.unavailable,
  addedAt: d.createdAt,
});

export interface WatchDeps {
  clientFor(userId: Types.ObjectId): Promise<GitHubClient>;
  markTokenRevoked(userId: Types.ObjectId): Promise<void>;
  cfg: Pick<CacheConfig, 'recheckCooldownMinutes'>;
  now?: () => Date;
}

/** The pull requests a player follows: paste a link to add one, and their state is re-checked on GitHub. */
export function watchRouter(deps: WatchDeps): Router {
  const router = Router();
  const now = deps.now ?? (() => new Date());

  const list = async (req: Express.Request) => {
    const docs = await WatchedPr.find({ userId: req.user!._id }).sort({ createdAt: -1 });
    const tracked = await trackedFor(req.user!._id, docs);
    return { prs: docs.map((d) => view(d, tracked.get(keyOf(d.repoFullName, d.number)))), limit: limitsFor(req.plan!).maxWatchedPrs };
  };

  router.get('/', async (req, res) => res.json(await list(req)));

  router.post('/', async (req, res) => {
    const parsed = bodySchema.safeParse(req.body);
    const ref = parsed.success ? parsePrLink(parsed.data.link) : null;
    if (!ref) return res.status(400).json({ code: 'INVALID_INPUT', error: 'Paste a pull request link, like github.com/owner/repo/pull/123.' });
    const user = req.user!;
    const repoLower = `${ref.owner}/${ref.repo}`.toLowerCase();
    if (await WatchedPr.exists({ userId: user._id, repoLower, number: ref.number })) return res.json(await list(req)); // already watching
    const limit = limitsFor(req.plan!).maxWatchedPrs;
    if (limit !== null && (await WatchedPr.countDocuments({ userId: user._id })) >= limit)
      return res.status(403).json({ code: 'PLAN_LIMIT', feature: 'maxWatchedPrs', limit, requiredPlan: 'pro', error: `You can watch up to ${limit} pull requests.` });

    let pull: Pull;
    try {
      pull = await (await deps.clientFor(user._id)).getPull(ref.owner, ref.repo, ref.number);
    } catch (err) {
      if ((err as { status?: number }).status === 404) return res.status(404).json({ code: 'NOT_FOUND', error: `${ref.owner}/${ref.repo}#${ref.number} wasn't found on GitHub.` });
      return githubFailure(res, err, deps, user._id);
    }
    try {
      await WatchedPr.updateOne({ userId: user._id, repoLower: snapshotOf(pull, now()).repoLower, number: pull.number }, { $set: snapshotOf(pull, now()) }, { upsert: true });
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err; // a double-click raced us: it's already there
    }
    res.json(await list(req));
  });

  router.delete('/:id', async (req, res) => {
    if (isValidObjectId(req.params.id)) await WatchedPr.deleteOne({ _id: req.params.id, userId: req.user!._id });
    res.json(await list(req));
  });

  /** Refreshes now running, per player: extra requests (double-clicks, two tabs) wait for it instead of asking GitHub again. */
  const running = new Map<string, Promise<number>>();

  async function recheck(userId: Types.ObjectId, force: boolean): Promise<number> {
    const cutoff = new Date(now().getTime() - deps.cfg.recheckCooldownMinutes * 60_000);
    const due = await WatchedPr.find({ userId, ...(force ? {} : { checkedAt: { $lt: cutoff } }) });
    const tracked = await trackedFor(userId, due);
    const stale = due.filter((d) => !tracked.has(keyOf(d.repoFullName, d.number))); // the Tracker keeps those current
    if (stale.length === 0) return 0;
    const gh = await deps.clientFor(userId);
    let next = 0;
    const worker = async () => {
      while (next < stale.length) {
        const doc = stale[next++];
        const [owner, repo] = doc.repoFullName.split('/');
        try {
          await WatchedPr.updateOne({ _id: doc._id }, { $set: snapshotOf(await gh.getPull(owner, repo, doc.number), now()) });
        } catch (err) {
          if ((err as { status?: number }).status === 404) await WatchedPr.updateOne({ _id: doc._id }, { $set: { unavailable: true, checkedAt: now() } });
          else throw err;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, stale.length) }, worker));
    return stale.length;
  }

  /** Asks GitHub again about every watched pull request not checked within the cooldown (`force` skips the cooldown). */
  router.post('/refresh', async (req, res) => {
    const user = req.user!;
    const id = String(user._id);
    let job = running.get(id);
    if (!job) {
      job = recheck(user._id, req.body?.force === true).finally(() => running.delete(id));
      running.set(id, job);
    }
    let checked: number;
    try {
      checked = await job;
    } catch (err) {
      return githubFailure(res, err, deps, user._id); // a revoked token or the rate limit; anything else is rethrown
    }
    res.json({ ...(await list(req)), checked });
  });

  return router;
}
