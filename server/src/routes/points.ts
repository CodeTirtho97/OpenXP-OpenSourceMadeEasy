import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { classifierConfig, levelsConfig, plansConfig, scoringConfig } from '../config/index.js';
import { calculatePoints, type PointsHistory } from '../scoring/points.js';
import { lockForClaim } from '../scoring/locking.js';
import { complexity, complexityParts } from '../classify/complexity.js';
import { mapLevel, slotFor } from '../classify/levelMapper.js';
import { normalizeLabels } from '../classify/labelNormalizer.js';

export const pointsRouter = Router();

/** Public, read-only: the numbers behind levels, points and classification, for the "How points work" page. */
pointsRouter.get('/config/levels', (_req, res) => {
  const c = classifierConfig;
  res.json({
    levels: levelsConfig,
    scoring: scoringConfig,
    classifier: {
      weights: c.weights,
      labelValues: c.labelValues,
      noLabelDefault: c.noLabelDefault,
      maintainerOverrides: c.maintainerOverrides,
      hardKeywords: c.hardKeywords,
      health: { weights: c.health.weights, hideBelow: c.health.hideBelow, recentDays: c.health.recentDays, staleDays: c.health.staleDays, staleRecency: c.health.staleRecency, replyWindowDays: c.health.replyWindowDays, unknownReply: c.health.unknownReply, unknownMerge: c.health.unknownMerge },
    },
  });
});

/**
 * Public, read-only: what Free and Pro include (Admin is internal; null = unlimited), and where to send a
 * Pro request (from PRO_REQUEST_EMAIL; null = requests not open yet). Mounted by app.ts with the config.
 */
export function publicPlans(requestEmail: string | undefined): RequestHandler {
  return (_req, res) => {
    res.json({ free: plansConfig.plans.free, pro: plansConfig.plans.pro, requestEmail: requestEmail ?? null });
  };
}

const classifySchema = z.object({
  labels: z.array(z.string().max(60)).max(20).default([]),
  body: z.string().max(20_000).default(''),
  commentsCount: z.number().int().min(0).max(10_000).default(0),
  stars: z.number().min(0).max(10_000_000).default(0),
  contributorsCount: z.number().int().min(0).max(1_000_000).nullable().default(null),
  isPractice: z.boolean().default(false),
});

/** Public and pure: how would OpenXP rate this issue? Runs the real classifier and returns every step. */
pointsRouter.post('/classify/preview', (req, res) => {
  const parsed = classifySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', issues: parsed.error.issues });
  const p = parsed.data;
  const labels = normalizeLabels(p.labels);
  const issue = { labels, body: p.body, commentsCount: p.commentsCount };
  const repo = { stars: p.stars, contributorsCount: p.contributorsCount };
  const C = complexity(issue, repo);
  res.json({ labels, parts: complexityParts(issue, repo), complexity: C, ...slotFor(C), ...mapLevel(C, labels, { isPractice: p.isPractice }) });
});

const maxLevel = levelsConfig.levels.length;
const previewSchema = z.object({
  userLevel: z.number().int().min(1).max(maxLevel),
  issueLevel: z.number().int().min(1).max(maxLevel),
  tier: z.enum(['EASY', 'MEDIUM', 'HARD']),
  stars: z.number().min(0).max(10_000_000),
  firstInOrg: z.boolean().default(false),
  /** How many merged PRs the user already has in this repo (1 = this is the 2nd). */
  mergedInRepo: z.number().int().min(0).max(100).default(0),
  easyInRepoAtLevel: z.number().int().min(0).max(100).default(0),
  docsOnly: z.boolean().default(false),
  isPractice: z.boolean().default(false),
  practiceAlreadyScored: z.boolean().default(false),
});

/** Public and pure: what would a merged PR be worth? Used by the points calculator. */
pointsRouter.post('/points/preview', (req, res) => {
  const parsed = previewSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', issues: parsed.error.issues });
  const p = parsed.data;

  const history: PointsHistory = {
    practiceScored: p.practiceAlreadyScored ? 1 : 0,
    easyInRepoAtLevel: () => p.easyInRepoAtLevel,
    isFirstInOrg: () => p.firstInOrg,
    mergedInRepo: () => p.mergedInRepo,
  };
  const basePoints = levelsConfig.levels[p.issueLevel - 1].points[p.tier];
  res.json(
    calculatePoints({
      pr: { mergedAt: new Date(), isDocsOnly: p.docsOnly },
      locked: lockForClaim({ level: p.issueLevel, tier: p.tier, basePoints }, p.userLevel),
      repo: { fullName: 'preview/repo', owner: 'preview', stars: p.stars, isPractice: p.isPractice },
      history,
    }),
  );
});
