import { Router } from 'express';
import { z } from 'zod';
import { levelsConfig, scoringConfig } from '../config/index.js';
import { calculatePoints, type PointsHistory } from '../scoring/points.js';
import { lockForClaim } from '../scoring/locking.js';

export const pointsRouter = Router();

/** Public, read-only: the numbers behind levels and points, for the "How points work" page. */
pointsRouter.get('/config/levels', (_req, res) => {
  res.json({ levels: levelsConfig, scoring: scoringConfig });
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
