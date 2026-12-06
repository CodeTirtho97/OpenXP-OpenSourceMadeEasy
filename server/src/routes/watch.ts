import { Router } from 'express';
import { z } from 'zod';
import { isGitHubAuthError, TokenRevokedError } from '../github/clientFor.js';
import type { GitHubClient } from '../github/client.js';
import { FetchCache } from '../models/FetchCache.js';
import { Repo } from '../models/Repo.js';
import { PlanLimitError, QuotaExceededError, type SearchService } from '../fetch/searchService.js';
import { watchKey } from '../fetch/searchKey.js';
import { limitsFor } from '../plans/plans.js';
import type { Types } from 'mongoose';

const bodySchema = z.object({ repo: z.string().trim().min(3).max(200) });

/** "owner/name", or a github.com link to the repo (or to anything inside it). */
export function parseRepoName(input: string): string | null {
  const m = input.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** Makes the next Watching view fetch again (the list changed), keeping the old results visible until then. */
const markStale = (userId: Types.ObjectId) => FetchCache.updateOne({ searchKey: watchKey(userId), fetchedAt: { $ne: null } }, { $set: { fetchedAt: new Date(0) } });

/** The repos a player follows. Their issues are fetched like a search (same cache, quota and feed), under the player's own key. */
export function watchRouter(deps: { clientFor(userId: Types.ObjectId): Promise<GitHubClient>; markTokenRevoked(userId: Types.ObjectId): Promise<void>; service: SearchService }): Router {
  const router = Router();
  const view = (req: Express.Request) => ({ repos: req.user!.watchedRepos, limit: limitsFor(req.plan!).maxWatchedRepos, searchKey: watchKey(req.user!._id) });

  router.get('/', (req, res) => res.json(view(req)));

  router.post('/', async (req, res) => {
    const parsed = bodySchema.safeParse(req.body);
    const name = parsed.success ? parseRepoName(parsed.data.repo) : null;
    if (!name) return res.status(400).json({ code: 'INVALID_INPUT', error: 'Enter a repo as owner/name, or paste its GitHub link.' });
    const user = req.user!;
    if (user.watchedRepos.some((r) => r.toLowerCase() === name.toLowerCase())) return res.json(view(req)); // already watching
    const limit = limitsFor(req.plan!).maxWatchedRepos;
    if (limit !== null && user.watchedRepos.length >= limit)
      return res.status(403).json({ code: 'PLAN_LIMIT', feature: 'maxWatchedRepos', limit, requiredPlan: 'pro', error: `You can watch up to ${limit} repos.` });

    const [owner, repo] = name.split('/');
    let item;
    try {
      item = await (await deps.clientFor(user._id)).getRepo(owner, repo);
    } catch (err) {
      if (err instanceof TokenRevokedError || isGitHubAuthError(err)) await deps.markTokenRevoked(user._id).catch(() => undefined);
      if ((err as { status?: number }).status === 404) return res.status(404).json({ code: 'NOT_FOUND', error: `${name} wasn't found on GitHub.` });
      throw err;
    }
    if (item.archived) return res.status(400).json({ code: 'INVALID_INPUT', error: `${item.full_name} is archived, so it has no open issues to follow.` });
    user.watchedRepos.push(item.full_name);
    await user.save();
    await markStale(user._id);
    res.json(view(req));
  });

  router.delete('/:owner/:name', async (req, res) => {
    const user = req.user!;
    const lower = `${req.params.owner}/${req.params.name}`.toLowerCase();
    user.set('watchedRepos', user.watchedRepos.filter((r) => r.toLowerCase() !== lower));
    await user.save();
    // Take its issues out of the list right away; the next refresh rebuilds the rest
    const repo = await Repo.findOne({ fullNameLower: lower }).select('_id').lean();
    if (repo) await FetchCache.updateOne({ searchKey: watchKey(user._id) }, { $pull: { repoIds: repo._id } });
    res.json(view(req));
  });

  /** Fetch the watched repos' issues (free while the last fetch is fresh; otherwise one of the day's fresh searches). */
  router.post('/refresh', async (req, res) => {
    if (req.user!.watchedRepos.length === 0) return res.status(400).json({ code: 'INVALID_INPUT', error: 'Watch a repo first.' });
    try {
      res.json(await deps.service.search(req.user!, req.plan!, { languages: [], minStars: 0, topics: [] }, req.body?.force === true, [...req.user!.watchedRepos]));
    } catch (err) {
      if (err instanceof PlanLimitError) return res.status(403).json({ code: 'PLAN_LIMIT', feature: err.feature, limit: err.limit, requiredPlan: 'pro', error: err.message });
      if (err instanceof QuotaExceededError)
        return res.status(429).json({ code: 'QUOTA_EXCEEDED', feature: 'freshFetches', limit: err.quota.limit, used: err.quota.used, resetsAt: err.quota.resetsAt, error: err.message });
      throw err;
    }
  });

  return router;
}
