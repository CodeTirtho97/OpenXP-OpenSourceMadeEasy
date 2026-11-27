import { Router } from 'express';
import { z } from 'zod';
import { currentUser } from '../auth/currentUser.js';
import { requireDb } from '../middleware/requireDb.js';

const patchSchema = z.object({
  preferredLangs: z.array(z.string().trim().min(1)).max(20).optional(),
  weeklyGoal: z.number().int().min(0).max(100).optional(),
});

export const meRouter = Router();

meRouter.get('/me', requireDb, async (_req, res) => {
  res.json(await currentUser());
});

meRouter.patch('/me', requireDb, async (req, res) => {
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid body', issues: parsed.error.issues });
  const user = await currentUser();
  Object.assign(user, parsed.data);
  await user.save();
  res.json(user);
});
