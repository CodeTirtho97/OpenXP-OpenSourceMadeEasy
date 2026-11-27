import { Router } from 'express';
import { z } from 'zod';
import { limitsFor } from '../plans/plans.js';

const presetSchema = z.object({
  name: z.string().trim().min(1).max(40),
  /** The Explore URL query string (filters + sort). */
  query: z.string().max(2000),
});

/** Named filter presets saved on the server (a Pro feature; limit from the plan). */
export const presetsRouter = Router();

presetsRouter.get('/', (req, res) => {
  res.json({ presets: req.user!.presets, limit: limitsFor(req.plan!).maxSavedPresets });
});

presetsRouter.post('/', async (req, res) => {
  const parsed = presetSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: 'A preset needs a name (up to 40 characters).' });
  const user = req.user!;
  const limit = limitsFor(req.plan!).maxSavedPresets;
  const existing = user.presets.findIndex((p) => p.name === parsed.data.name);
  if (existing === -1 && limit !== null && user.presets.length >= limit) {
    return res.status(403).json({
      code: 'PLAN_LIMIT',
      feature: 'maxSavedPresets',
      limit,
      requiredPlan: 'pro',
      error: limit === 0 ? 'Saved presets are a Pro feature.' : `You can save up to ${limit} presets.`,
    });
  }
  if (existing === -1) user.presets.push(parsed.data);
  else user.presets[existing].query = parsed.data.query; // same name: overwrite
  await user.save();
  res.json({ presets: user.presets, limit });
});

presetsRouter.delete('/:name', async (req, res) => {
  const user = req.user!;
  user.set(
    'presets',
    user.presets.filter((p) => p.name !== req.params.name),
  );
  await user.save();
  res.json({ presets: user.presets, limit: limitsFor(req.plan!).maxSavedPresets });
});
